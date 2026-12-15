"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Gamepad2,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";

const navigation = [
  {
    label: "Today",
    href: "/",
  },
  {
    label: "Games",
    href: "/games",
  },
  {
    label: "Results",
    href: "/results",
  },
  {
    label: "Model",
    href: "/model",
  },
];

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  function active(href: string) {
    if (href === "/") {
      return pathname === "/";
    }

    return pathname.startsWith(href);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#080b10]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[74px] max-w-7xl items-center justify-between px-5 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-3"
          onClick={() => setOpen(false)}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-sm font-black text-black shadow-[0_0_30px_rgba(249,115,22,.15)]">
            PA
          </div>

          <div>
            <div className="font-bold tracking-tight text-white">
              Possession Atlas
            </div>
            <div className="text-[10px] font-semibold tracking-[0.18em] text-zinc-600">
              BASKETBALL INTELLIGENCE
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`text-sm font-medium transition ${
                active(item.href)
                  ? "text-white"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 md:flex">
          <Activity size={13} />
          System Ready
        </div>

        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setOpen((value) => !value)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-zinc-300 md:hidden"
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open && (
        <div className="border-t border-white/10 bg-[#080b10] px-5 py-4 md:hidden">
          <div className="space-y-1">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium ${
                  active(item.href)
                    ? "bg-white/[0.06] text-white"
                    : "text-zinc-400"
                }`}
              >
                {item.label}

                {item.href === "/games" && (
                  <Gamepad2 size={16} />
                )}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}