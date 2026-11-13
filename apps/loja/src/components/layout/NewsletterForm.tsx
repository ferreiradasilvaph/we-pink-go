"use client";

import { useActionState } from "react";
import { subscribeNewsletterAction, type NewsletterState } from "@/app/actions/newsletter";

const initial: NewsletterState = {};

export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribeNewsletterAction, initial);

  if (state.ok) {
    return (
      <p className="text-sm font-semibold text-pink-soft" role="status">
        Pronto! Seus cupons chegam por e-mail.
      </p>
    );
  }

  return (
    <form action={action} className="max-w-sm space-y-2">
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
          disabled={pending}
          className="h-11 px-5 rounded-full bg-pink font-bold text-sm hover:bg-pink-deep disabled:opacity-60"
        >
          {pending ? "..." : "Quero"}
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
