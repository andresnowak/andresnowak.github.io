"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toggleTheme } from "@/lib/theme";

export default function InteractiveTerminal({ latestPost, bare = false }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([
    {
      cmd: "whoami",
      out: "andresnowak: AI (LLM pretraining), software engineering, and systems",
    },
  ]);

  function runCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();

    if (lower === "clear") {
      setHistory([]);
      return;
    }

    let out = "";
    if (lower === "help") {
      out = "commands: help, whoami, pwd, focus, ls, blog, github, theme, date, clear";
    } else if (lower === "whoami") {
      out = "Andres Nowak (@andresnowak): AI (LLM pretraining), software engineering, and LLM systems.";
    } else if (lower === "pwd") {
      out = "/home/andresnowak/andresnowak.github.io";
    } else if (lower === "date") {
      out = new Date().toUTCString();
    } else if (lower === "focus") {
      out = "[0] Software Engineering   [1] AI   [2] Systems";
    } else if (lower === "ls") {
      out = latestPost
        ? `about.md   blog/   content/blog/${latestPost.slug}.md`
        : "about.md   blog/";
    } else if (lower === "blog") {
      out = "opening /blog ...";
      router.push("/blog");
    } else if (lower === "github") {
      out = "https://github.com/andresnowak";
      window.open("https://github.com/andresnowak", "_blank", "noopener");
    } else if (lower === "theme") {
      toggleTheme();
      out = "toggled color theme.";
    } else {
      out = `zsh: command not found: ${cmd} (try 'help')`;
    }

    setHistory((prev) => [...prev.slice(-5), { cmd, out }]);
  }

  return (
    <div
      className={
        bare
          ? "font-mono-tech text-xs"
          : "surface-card overflow-hidden font-mono-tech text-xs"
      }
    >
      <div
        className={`flex items-center justify-between text-[0.7rem] text-[var(--muted)] ${
          bare
            ? "pb-2.5"
            : "border-b border-[var(--border)] px-3.5 py-2"
        }`}
      >
        <span>{bare ? "type 'help'" : 'interactive shell — type "help"'}</span>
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

      <div className={bare ? "space-y-2 pt-1" : "space-y-2 p-3.5"}>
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
