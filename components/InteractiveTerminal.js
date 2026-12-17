"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toggleTheme } from "@/lib/theme";

export default function InteractiveTerminal({ latestPost }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([
    {
      cmd: "whoami",
      out: "andresnowak: AI (LLM pretraining), software engineering, and systems",
    },
  ]);

  const commands = {
    help: () =>
      "commands: help, whoami, pwd, focus, ls, blog, github, theme, date, clear",
    whoami: () =>
      "Andres Nowak (@andresnowak): AI (LLM pretraining), software engineering, and LLM systems.",
    pwd: () => "/home/andresnowak/andresnowak.github.io",
    date: () => new Date().toUTCString(),
    focus: () => "[0] Software Engineering   [1] AI   [2] Systems",
    ls: () =>
      latestPost
        ? `about.md   blog/   content/blog/${latestPost.slug}.md`
        : "about.md   blog/",
    blog: () => {
      router.push("/blog");
      return "opening /blog ...";
    },
    github: () => {
      window.open("https://github.com/andresnowak", "_blank", "noopener");
      return "https://github.com/andresnowak";
    },
    theme: () => {
      toggleTheme();
      return "toggled color theme.";
    },
  };

  function runCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();

    if (lower === "clear") {
      setHistory([]);
      return;
    }

    const out = commands[lower]
      ? commands[lower]()
      : `zsh: command not found: ${cmd} (try 'help')`;

    setHistory((prev) => [...prev.slice(-5), { cmd, out }]);
  }

  return (
    <div className="text-xs">
      <div className="flex items-center justify-between pb-2.5 text-[0.7rem] text-[var(--muted)]">
        <span>type &apos;help&apos;</span>
        <div className="flex gap-1.5">
          {["help", "focus", "blog", "theme"].map((quick) => (
            <button
              key={quick}
              type="button"
              onClick={() => runCommand(quick)}
              className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[0.68rem] text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            >
              {quick}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 pt-1">
        {history.map((entry, idx) => (
          <div key={idx} className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[var(--accent)]">$</span>
              <span className="text-[var(--fg)]">{entry.cmd}</span>
            </div>
            <div className="pl-4 text-[var(--fg-secondary)]">{entry.out}</div>
          </div>
        ))}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCommand(input);
            setInput("");
          }}
          className="flex items-center gap-2 pt-0.5"
        >
          <span className="text-[var(--accent)]">$</span>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="enter command..."
            aria-label="Interactive terminal command"
            className="w-full bg-transparent text-[var(--fg)] placeholder:text-[var(--muted)]/60 outline-none"
          />
        </form>
      </div>
    </div>
  );
}
