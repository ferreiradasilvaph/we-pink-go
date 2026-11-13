"use client";

import { useState, type FormEvent } from "react";

type State = { ok?: boolean; error?: string; pending?: boolean };

/** Campo "Receba cupons" da vitrine estática: envia para a loja via POST /api/newsletter. */
export function NewsletterFormFetch() {
  const [state, setState] = useState<State>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setState({ pending: true });
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: String(data.get("email") ?? ""), website: String(data.get("website") ?? "") }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) setState({ ok: true });
      else setState({ error: json.error ?? "Não deu certo agora. Tente de novo em instantes." });
    } catch {
      setState({ error: "Não deu certo agora. Tente de novo em instantes." });
    }
  }

  if (state.ok) {
    return (
      <p className="text-sm font-semibold text-pink-soft" role="status">
        Pronto! Seus cupons chegam por e-mail.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="max-w-sm space-y-2">
      <div className="flex gap-2">
        <label htmlFor="newsletter" className="sr-only">
          Seu e-mail
        </label>
        <input
          id="newsletter"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Receba cupons por e-mail"
          className="flex-1 h-11 rounded-full px-4 text-sm text-ink bg-white"
        />
        {/* Honeypot: invisível para pessoas; robôs costumam preencher. */}
        <div className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden" aria-hidden="true">
          <label htmlFor="newsletter-website">Não preencha</label>
          <input id="newsletter-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <button
          disabled={state.pending}
          className="h-11 px-5 rounded-full bg-pink font-bold text-sm hover:bg-pink-deep disabled:opacity-60"
        >
          {state.pending ? "..." : "Quero"}
        </button>
      </div>
      {state.error && (
        <p className="text-xs font-semibold text-pink-soft" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
