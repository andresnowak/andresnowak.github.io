---
title: "Do you need all the Topk activated experts for every token?"
date: "2026-12-17"
summary: "Exploring dynamic compute in Mixture-of-Experts from two angles: pruning low score routed experts at inference, and pretraining models with explicit Zero Computation Experts."
---

This post shares two experiments I worked on during my Winter 2025 semester project at EPFL under the supervision of [Prof. Martin Jaggi](https://people.epfl.ch/martin.jaggi).

Standard Mixture-of-Experts (MoE) layers route *every* token through the exact same number of active FFN experts (top-$k$), regardless of how much compute that token needs in reality.

So, this raises a simple question: **do tokens actually need all the $\text{top-k}$ experts?**

I looked at this from two opposite directions:

1. **Post-hoc router inspection**: Here, we take pretrained MoE models ([DeepSeek-MoE](https://arxiv.org/abs/2401.06066), [Trinity Nano](https://github.com/arcee-ai/trinity-large-tech-report), and [OLMoE](https://arxiv.org/abs/2409.02060)) and we simply deactivate the routed experts whose router score falls below a threshold $p$ at inference time, after entering the $\text{top-k}$ and being normalized. The intuition of this method is the routers given weights, should reflect somewhat how important the expert is for a given token.
2. **Pretraining with Zero-Computation Experts**: Explicitly give the router a zero-cost path ($E_{\text{zero}}(x) = 0$) in Megatron-LM and train [Qwen3](https://arxiv.org/abs/2505.09388)-style 3B and 7B MoE models to see whether dynamic compute actually saves wall-clock time without hurting quality. This builds on earlier work like [MoE++](https://arxiv.org/abs/2410.07348) and [AdaMoE](https://arxiv.org/abs/2406.13233), as well as concurrent work like [LongCat-Flash](https://arxiv.org/abs/2509.01322) that came out while I was working on it.

Code for both experiments is public: [moe-router-exploration](https://github.com/andresnowak/moe-router-exploration) and [SwissAi-Megatron-LM (`zero-experts`)](https://github.com/andresnowak/SwissAi-Megatron-LM/tree/zero-experts) (plus the [WandB training report](https://api.wandb.ai/links/andresnowak-epfl/9efko4ao)).

---

## 1. What Pretrained Routers Already Learn (Threshold Pruning)

For each token $x_t$, a standard MoE computes a weighted sum over its selected top-$k$ experts:

$$
o_t = \sum_{i \in \mathcal{I}_t} g_{i,t}\,\text{FFN}_i(x_t), \qquad h'_t = x_t + o_t
$$

To test how much of that top-$k$ computation is effectively redundant, we apply a simple hard threshold $p$ to the router weight outputs at inference time, setting $g_{i,t} = 0$ whenever $g_{i,t} < p$ (skipping that expert's FFN entirely):

```mermaid
flowchart LR
  X["Token x_t"] --> R["Router Top-k"]
  R --> T{"Score g_i >= p?"}
  T -- Yes --> FFN["Run FFN_i(x_t)"]
  T -- No --> SKIP["Skip (g_i = 0)"]
  FFN --> SUM["Weighted Sum + Shared + Residual"]
  SKIP --> SUM
```

We evaluated three open base MoEs (via [lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness)) with noticeably different architectures and balancing strategies:

| Model | Routed Experts ($N$) | Top-$k$ | Shared Experts | Load Balancing |
| --- | --- | --- | --- | --- |
| [**DeepSeek-MoE 16B**](https://arxiv.org/abs/2401.06066) | 64 | 6 | 2 | Sequence-wise aux loss |
| [**Trinity Nano**](https://github.com/arcee-ai/trinity-large-tech-report) | 128 | 8 | 1 | [Aux-loss-free bias](https://arxiv.org/abs/2408.15664) + seq aux loss |
| [**OLMoE 1B-7B**](https://arxiv.org/abs/2409.02060) | 64 | 8 | 0 | Micro-batch aux loss |

### Models with shared experts survive aggressive pruning

On **DeepSeek-MoE**, thresholding at $p = 0.05$ skips roughly **40%** of all $\text{Tokens} \times \text{Top-}k$ routed expert operations across layers (over 50% in early and penultimate layers). In practice, that drops **1–2 routed experts per token on average** (and up to 3 to 4 experts in early/late layers), bringing the effective routed top-$k$ down from **6** to roughly **~3.6–4.5** active routed experts per token (on top of the 2 always-active shared experts). Yet downstream accuracy barely moves:

![plot](deepseek-threshold.json)

**Trinity Nano** is even more striking. Because it uses sigmoid routing with renormalization and a scalar router scale ($\lambda = 2.826$, as in [DeepSeek-V3](https://arxiv.org/abs/2412.19437)) alongside [auxiliary-loss-free bias balancing](https://arxiv.org/abs/2408.15664), a threshold of $p = 0.30$ (so after applying $\lambda$) deactivates **~50%** of routed expert operations (averaging ~2 dropped experts per token, and up to 60% in early layers) with almost flat accuracy:

![plot](trinity-threshold.json)

### Without shared experts and pure micro-batch aux loss, pruning breaks much earlier

On **OLMoE**, thresholding at $p = 0.03$ (~20% ops skipped) still holds up, but by $p = 0.05$ (~55% skipped) MMLU drops nearly **14 points** (`0.5350` → `0.3970`), and by $p = 0.10$ it collapses to random chance:

![plot](olmoe-threshold.json)

Three hypotheses stand out here:

1. **Shared experts absorb generic token work.** This is the core motivation behind shared expert isolation in [DeepSeekMoE (Dai et al., 2024)](https://arxiv.org/abs/2401.06066), the dedicated shared experts handle common, repetitive patterns across contexts so the routed experts can specialize, which also makes it safe to skip low confidence routed experts on the easier tokens.
2. **Lower layer routed experts can silently contribute very little.** Consistent with recent observations from ["silent expert death" in lower MoE layers (Jin et al., 2026)](https://alltoall.notion.site/save-lower-layer-moe-experts-llal), where lower layer expert weight norms shrink and bypassing them barely changes output quality despite healthy load-balancing metrics. Early layers are where the threshold pruning removes the highest fraction of routed calls (>50% in DeepSeek-MoE and up to 60% in Trinity Nano) without hurting the accuracy of the model.
3. **Auxiliary balancing losses distort what router probabilities mean.** An auxiliary loss pushes router scores directly toward uniform. So, even if an expert doesn't want to work with a token, the router may still assign it a non-trivial probability to satisfy the load balance, forcing the expert itself to output a near-zero vector ($\text{FFN}_i(x) \approx 0$) *(I didn't directly test this here, so checking whether these experts actually output near-zero norms would be a great follow-up.)* In contrast, auxiliary-loss-free bias balancing shifts only the top-$k$ selection threshold, leaving the actual gating weights representation cleaner.

---

## 2. Training With Explicit Zero-Computation Experts

If models can already ignore a huge slice of routed experts at inference, why pay for them during **training**?

Inspired by [MoE++](https://arxiv.org/abs/2410.07348), [AdaMoE](https://arxiv.org/abs/2406.13233), and [LongCat-Flash](https://arxiv.org/abs/2509.01322), we add $Z$ **Zero-Computation Experts** alongside $N_{\text{FFN}}$ real SwiGLU experts (so total router slots are $N = N_{\text{FFN}} + Z$), defined simply as:

$$
E_i(x) = \begin{cases} \text{FFN}_i(x), & i \in \mathcal{S}_{\text{FFN}}, \\ 0, & i \in \mathcal{S}_{\text{zero}}. \end{cases}
$$

```mermaid
flowchart LR
  T["Token X_t"] --> G["Router Top-k + Post-Softmax"]
  G -->|"e in S_FFN"| D["Dispatch to FFN Expert"]
  G -->|"e in S_zero"| S["Skip Dispatch (0 FLOPs)"]
  D --> O["Weighted Sum + Residual X_t"]
  S --> O
```

### Why only pure zero experts ($x \mapsto 0$) instead of identity ($x \mapsto x$)?

Prior papers like MoE++ (which mixes zero, copy, and constant experts) and LongCat-Flash (whose 256 zero-computation experts return their input unchanged) use identity/copy experts ($E_{\text{id}}(x) = x$).

In a pre-norm residual MoE layer with $\tilde{h}_t = \text{Norm}(h_t)$:

$$
h'_t = h_t + \sum_{i \in \mathcal{I}_t} g_{i,t} E_i(\tilde{h}_t)
$$

- **Pure zero expert ($E_{\text{zero}}(x) = 0$):** if all $k$ selected slots are zero experts, the MoE sum vanishes and the residual connection alone already gives an exact identity pass: $h'_t = h_t + 0 = h_t$.
- **Identity / copy expert ($E_{\text{id}}(x) = x$):** routing weight $g_{\text{id},t}$ to an identity expert produces $h'_t = h_t + g_{\text{id},t}\,\tilde{h}_t + \sum_{i \in \mathcal{I}_t \setminus \{\text{id}\}} g_{i,t} E_i(\tilde{h}_t)$, which just adds an extra weighted copy of the normalized $\tilde{h}_t$ input on top of the residual $h_t$ that is already there.

So, in my view, a **pure zero expert** is cleaner: it already gives you both variable-$k$ routing and a true skip path without double-counting the residual. Similarly, setting the number of zero experts as $Z \le k$, avoids forcing the router to disambiguate over hundreds of identical zero expert slots (LongCat-Flash uses 256 zero-computation experts for top-12, that in my opinion seemed strange to me).

### Controlling the zero-expert budget via Lagrange multipliers

Because $E_{\text{zero}}(x) = 0$ produces no task-loss gradient into the router for zero slots, we adopt the weighted micro-batch auxiliary load balancing loss from [MoE++](https://arxiv.org/abs/2410.07348) — which adds per-expert weights $\tau_i$ to the [Switch Transformers](https://arxiv.org/abs/2101.03961) balancing loss — while adding the $1/K$ normalization on $f_i$ (as in [DeepSeekMoE](https://arxiv.org/abs/2401.06066)) that MoE++ omitted so $\sum_i f_i = 1$ matches $\sum_i P_i = 1$:

$$
\mathcal{L}_{\text{aux}} = N \sum_{i=1}^{N} \tau_i f_i P_i, \qquad \tau_i = \begin{cases} 1, & i \in \mathcal{S}_{\text{FFN}}, \\ \tau, & i \in \mathcal{S}_{\text{zero}}, \end{cases}
$$

where $f_i = \frac{1}{T \cdot K} \sum_{x \in T} \mathbb{1}[i \in \mathcal{I}_x]$ and $P_i = \frac{1}{T} \sum_{x \in T} \text{probs}(x, i)$.

At the balanced optimum ($f_i = P_i$), minimizing $N \sum_i \tau_i P_i^2$ subject to $\sum_i P_i = 1$ via the Lagrangian

$$
\mathcal{F}(P, \lambda) = N \sum_{i=1}^{N} \tau_i P_i^2 - \lambda \left(\sum_{i=1}^{N} P_i - 1\right)
$$

gives $\frac{\partial \mathcal{F}}{\partial P_i} = 2 N \tau_i P_i - \lambda = 0$, and therefore:

$$
P_i^* = \frac{1}{\tau_i \sum_{j=1}^{N} \frac{1}{\tau_j}}, \qquad \mathcal{L}_{\text{aux}}^* = \frac{N}{\sum_{j=1}^{N} \frac{1}{\tau_j}}.
$$

This gives us a clean closed-form dial for selecting the total possible fraction of token to expert assignments that are routed to the zero experts:

$$
P_{\text{zero}}^*(\tau) = \frac{Z / \tau}{N_{\text{FFN}} + Z / \tau} = \frac{Z}{N_{\text{FFN}}\,\tau + Z}.
$$

Lower $\tau$ penalizes zero-expert traffic less, smoothly dialing up sparsity:

![plot](zero-expert-analytical-tau.json)

---

## 3. Pretraining Results on GH200's

We implemented the zero expert dispatch skipping in Megatron-LM and ran two sets of pretraining ablations following the **[Qwen3-MoE](https://arxiv.org/abs/2505.09388) architecture** (post-top-$k$ softmax routing, SwiGLU expert FFNs, no shared expert):

- **Data & tokenizer**: Pretrained on filtered FineWeb web text (`swissai-fineweb-filterrobots-merge`) with the `swiss-ai/Apertus-70B-2509` tokenizer (`seq_len = 4096`, `global_batch = 512`, `micro_batch = 8`, `aux_loss_coeff = 10^-3`).
- **Hardware & parallelism**: **8 nodes on the CSCS SwissAI cluster** (`TP=1`, `PP=1`, `EP=4`; 54 node-hours total across the three 3B runs, 105 node-hours across the three 7B runs).
- **Models**:
  1. **Qwen3-3B-A0.6B** ($N_{\text{FFN}}=32$, $K=6$, $d_{\text{model}}=1024$, $d_{\text{FFN}}=1024$) — **token-matched** (10B tokens: 500M warmup + stable + 1B WSD decay) to validate correctness.
  2. **Qwen3-7B-A1B** ($N_{\text{FFN}}=64$, $K=8$, $d_{\text{model}}=2048$, $d_{\text{FFN}}=1024$) — **wall-clock matched** (500M warmup + 4h stable training + 1B decay) so the throughput speedups directly translate into being able see more tokens during training.

### The systems bottleneck: memory-bound vs. compute-bound GEMMs

On the smaller **3B-A0.6B** model, skipping 24–39% of expert dispatches only improved throughput by **~10 TFLOPs/GPU**. With $d_{\text{model}} = 1024$ and the small per expert token counts, Megatron's `TEGroupedGEMM` was already heavily memory bandwidth bound, so dropping tokens barely shortened the training time.

But, once we doubled $d_{\text{model}}$ to `2048` for the **7B-A1B** model, the hardware speedup showed up clearly across the entire training run ([WandB](https://api.wandb.ai/links/andresnowak-epfl/9efko4ao)):

- **Baseline ($Z = 0$)**: `192.1` median TFLOPs/GPU → **11.33B tokens** (`5,402` steps), final LM loss **`2.507`**
- **$Z = 8,\;\tau = 0.3$**: `221.9` median TFLOPs/GPU (**+29.8 TFLOPs/GPU**, +15.5%) → **12.84B tokens** (`6,121` steps), final LM loss **`2.495`**
- **$Z = 8,\;\tau = 0.2$**: `229.9` median TFLOPs/GPU (**+37.8 TFLOPs/GPU**, +19.7%) → **13.26B tokens** (`6,325` steps), final LM loss **`2.499`**

![plot](qwen7b-tflops.json)

Because all three 7B runs trained for the exact same 4-hour wall-clock budget (plus a 1B-token WSD decay), the higher throughput lets both zero-expert runs process **1.5B–1.9B extra tokens** and finish at a slightly lower language modeling loss:

![plot](qwen7b-lm-loss.json)

Empirically, the zero-expert routed fraction tracks close to, though slightly below, the analytical target fraction of zero expert usage($0.29$ for $\tau=0.3$ and $0.39$ for $\tau=0.2$) and shifts a lot over the course of training:

![plot](qwen7b-zero-fraction.json)

Downstream evaluation numbers on **Qwen3-7B-A1B** (wall-clock matched, 11.3B–13.3B tokens). Note the random-chance baselines: for this token scale training, **Winogrande** (`0.50` chance) is pure random noise and **HellaSwag** (`0.25` chance) was very close to random, while **BLiMP** (`0.50` chance) and **LAMBADA** (`~0.00` open-vocab chance) gave us some singal:

| Task | Chance | Baseline ($Z=0$) | $Z=8,\;\tau=0.3$ (~29% zero) | $Z=8,\;\tau=0.2$ (~39% zero) |
| --- | --- | --- | --- | --- |
| **BLiMP** (acc) | 0.50 | 0.6971 | **0.7274** | 0.7171 |
| **LAMBADA OpenAI** (acc) | ~0.00 | 0.0949 | **0.1851** | 0.1667 |
| **LAMBADA Standard** (acc) | ~0.00 | 0.0846 | 0.0961 | **0.1073** |
| **HellaSwag** (acc\_norm) | 0.25 | 0.3191 | **0.3429** | 0.3328 |
| **HellaSwag** (acc) | 0.25 | 0.2878 | **0.3000** | 0.2938 |
| **Winogrande** (acc) *(random — 0.50 chance)* | 0.50 | 0.5012 | 0.5099 | 0.4964 |

On the token-matched **3B-A0.6B** sanity check, zero experts also matched the baseline on the above-chance tasks (BLiMP `0.7250` vs `0.7256` at $\tau=0.6$; LAMBADA OpenAI `0.1259` vs `0.1844` at $\tau=0.6$; Winogrande remained at ~0.50 chance across all runs).

---

## 4. Takeaways & Ideas

- **Fixed top-$k$ wastes real compute.** Even in off the shelf MoEs with shared experts, already 40% to 50% of routed expert calls can be zeroed out post-hoc with minimal accuracy loss.
- **Router probabilities aren't the whole story.** Next, I think it is good to measure **expert output magnitudes** $\|E_i(x_t)\|$ alongside router scores when trying to understand expert specialization and usage, especially on global batch balanced models like [Qwen3-MoE](https://arxiv.org/abs/2505.09388) and [Kimi K3](https://arxiv.org/abs/2607.24653), to see whether the experts themselves learn to self silence tokens they don't care about (or silently die in lower layers, as in [Jin et al., 2026](https://alltoall.notion.site/save-lower-layer-moe-experts-llal)), even when the balancing loss or bias selection forces the router to pick them.
- **Stronger gradient signal for routed experts.** Because  of uniform load balancing, tokens are spread evenly across all $N$ experts and each routed expert only sees a $\frac{k}{N}$ fraction of tokens per step and consequently will get proportionally sparser gradient updates compared to the rest of the model.

---

## References

- Fedus et al. (2022). *Switch Transformers: Scaling to Trillion Parameter Models with Simple and Efficient Sparsity*. [arXiv:2101.03961](https://arxiv.org/abs/2101.03961)
- Dai et al. (2024). *DeepSeekMoE: Towards Ultimate Expert Specialization in Mixture-of-Experts Language Models*. [arXiv:2401.06066](https://arxiv.org/abs/2401.06066)
- Zeng et al. (2024). *AdaMoE: Token-Adaptive Routing with Null Experts for Mixture-of-Experts Language Models*. [arXiv:2406.13233](https://arxiv.org/abs/2406.13233)
- Gao et al. (2024). *The Language Model Evaluation Harness* (v0.4.3). [Zenodo DOI](https://zenodo.org/records/12608602) · [GitHub](https://github.com/EleutherAI/lm-evaluation-harness)
- Wang et al. (2024). *Auxiliary-Loss-Free Load Balancing Strategy for Mixture-of-Experts*. [arXiv:2408.15664](https://arxiv.org/abs/2408.15664)
- Muennighoff et al. (2025). *OLMoE: Open Mixture-of-Experts Language Models*. [arXiv:2409.02060](https://arxiv.org/abs/2409.02060)
- Jin et al. (2024). *MoE++: Accelerating Mixture-of-Experts Methods with Zero-Computation Experts*. [arXiv:2410.07348](https://arxiv.org/abs/2410.07348)
- DeepSeek-AI (2025). *DeepSeek-V3 Technical Report*. [arXiv:2412.19437](https://arxiv.org/abs/2412.19437)
- Yang et al. (2025). *Qwen3 Technical Report*. [arXiv:2505.09388](https://arxiv.org/abs/2505.09388)
- Tian et al. (2025). *Towards Greater Leverage: Scaling Laws for Efficient Mixture-of-Experts Language Models*. [arXiv:2507.17702](https://arxiv.org/abs/2507.17702)
- Meituan LongCat Team (2025). *LongCat-Flash Technical Report*. [arXiv:2509.01322](https://arxiv.org/abs/2509.01322)
- Singh et al. (2026). *Arcee Trinity Large Technical Report*. [GitHub](https://github.com/arcee-ai/trinity-large-tech-report)
- Jin, H., Li, L., Han, X., Liu, X., Wen, H., Zhao, T., Yin, Q., & Huang, B. (2026). *Mitigate Silent Expert Death In Ultra-Sparse MoE*. [Notion Site](https://alltoall.notion.site/save-lower-layer-moe-experts-llal)
- Kimi Team (2026). *Kimi K3: Open Frontier Intelligence*. [arXiv:2607.24653](https://arxiv.org/abs/2607.24653)
