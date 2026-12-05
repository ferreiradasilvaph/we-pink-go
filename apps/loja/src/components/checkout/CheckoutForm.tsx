"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { startCheckoutAction, type CheckoutActionState } from "@/app/actions/checkout";
import { useCart, cartSubtotal } from "@pinkgo/shared/ui/store/cart";
import { formatBRL, formatInstallments } from "@pinkgo/shared/ui/lib/money";
import { useAvailability } from "@/components/availability/useAvailability";
import { BR_STATES } from "@/lib/validation";
import { ProductImage } from "@pinkgo/shared/ui/components/product/ProductImage";
import { trackMeta, centsToValue } from "@pinkgo/shared/ui/lib/meta-pixel";

const INITIATE_CHECKOUT_KEY = "pinkgo-meta-initiate-checkout";

const initial: CheckoutActionState = {};

export type ShippingConfig = { baseCents: number; freeThresholdCents: number };

export function CheckoutForm({ mode, shipping: cfg }: { mode: "sandbox" | "live"; shipping: ShippingConfig }) {
  const [state, action, pending] = useActionState(startCheckoutAction, initial);
  const { items: cartItems, hydrated } = useCart();
  // Preço real do banco (o mesmo que o servidor cobra), por cima do que o carrinho guardou.
  const av = useAvailability(cartItems.map((i) => i.slug));
  const items = cartItems.map((i) => (av?.[i.slug] ? { ...i, priceCents: av[i.slug].priceCents } : i));
  const [cepLoading, setCepLoading] = useState(false);
  const [address, setAddress] = useState({ street: "", district: "", city: "", state: "" });

  const subtotal = cartSubtotal(items);
  // Mesma regra do servidor (getShippingCents), com os valores vindos da configuração real.
  const shipping = cfg.freeThresholdCents > 0 && subtotal >= cfg.freeThresholdCents ? 0 : cfg.baseCents;
  const total = subtotal + shipping;
  const v = state.values ?? {};

  // Autopreenchimento de endereço pelo CEP (ViaCEP)
  const lookupCep = async (raw: string) => {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setAddress({
          street: data.logradouro ?? "",
          district: data.bairro ?? "",
          city: data.localidade ?? "",
          state: data.uf ?? "",
        });
      }
    } catch {
      /* usuário preenche manualmente */
    } finally {
      setCepLoading(false);
    }
  };

  // Quando a action devolve erros, o React 19 reseta o formulário: restauramos o endereço digitado.
  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (v.street || v.city) {
      setAddress({ street: v.street ?? "", district: v.district ?? "", city: v.city ?? "", state: v.state ?? "" });
    }
  }

  // InitiateCheckout: uma vez por carrinho, quando o cliente chega ao checkout (pelo carrinho ou por
  // "Comprar agora"). Recarregar a página ou voltar de um erro de validação não repete o evento; só um
  // carrinho diferente conta como um novo início de checkout.
  const cartSignature = cartItems.map((i) => `${i.productId}:${i.quantity}`).sort().join("|");
  useEffect(() => {
    if (!hydrated || !cartSignature) return;
    try {
      if (sessionStorage.getItem(INITIATE_CHECKOUT_KEY) === cartSignature) return;
      sessionStorage.setItem(INITIATE_CHECKOUT_KEY, cartSignature);
    } catch {
      /* sessionStorage indisponível: segue e envia */
    }
    const current = useCart.getState().items;
    trackMeta("InitiateCheckout", {
      content_ids: current.map((i) => i.productId),
      content_type: "product",
      contents: current.map((i) => ({ id: i.productId, quantity: i.quantity, item_price: centsToValue(i.priceCents) })),
      num_items: current.reduce((n, i) => n + i.quantity, 0),
      value: centsToValue(cartSubtotal(current)),
      currency: "BRL",
    });
  }, [hydrated, cartSignature]);

  if (!hydrated) return <p className="text-ink-soft">Carregando...</p>;

  if (items.length === 0) {
    return (
      <div className="rounded-blob bg-white p-12 text-center space-y-4">
        <p className="font-display font-bold text-2xl">Nada no carrinho ainda</p>
        <Link href="/produtos" className="inline-flex h-12 px-8 items-center rounded-full bg-pink text-white font-bold">
          Ver produtos
        </Link>
      </div>
    );
  }

  const err = state.errors ?? {};

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(items.map((i) => ({ productId: i.productId, quantity: i.quantity })))}
      />

      <div className="space-y-8">
        <fieldset className="bg-white rounded-blob p-6 sm:p-8 space-y-4">
          <legend className="font-display font-bold text-2xl px-2 -ml-2">Seus dados</legend>
          <Field label="Nome completo" name="name" error={err.name} defaultValue={v.name} autoComplete="name" />
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="E-mail" name="email" type="email" error={err.email} defaultValue={v.email} autoComplete="email" />
            <Field label="Celular / WhatsApp" name="phone" error={err.phone} defaultValue={v.phone} placeholder="(11) 99999-9999" autoComplete="tel" />
          </div>
          <Field label="CPF" name="cpf" error={err.cpf} defaultValue={v.cpf} placeholder="000.000.000-00" inputMode="numeric" />
        </fieldset>

        <fieldset className="bg-white rounded-blob p-6 sm:p-8 space-y-4">
          <legend className="font-display font-bold text-2xl px-2 -ml-2">Entrega</legend>
          <div className="grid sm:grid-cols-[160px_1fr] gap-4">
            <Field
              label={cepLoading ? "CEP (buscando...)" : "CEP"}
              name="zip"
              error={err.zip}
              defaultValue={v.zip}
              placeholder="00000-000"
              inputMode="numeric"
              onBlur={(e) => lookupCep(e.target.value)}
              autoComplete="postal-code"
            />
            <Field
              label="Rua"
              name="street"
              error={err.street}
              value={address.street}
              onChange={(e) => setAddress({ ...address, street: e.target.value })}
              autoComplete="address-line1"
            />
          </div>
          <div className="grid sm:grid-cols-[140px_1fr] gap-4">
            <Field label="Número" name="number" error={err.number} defaultValue={v.number} />
            <Field label="Complemento (opcional)" name="complement" defaultValue={v.complement} />
          </div>
          <div className="grid sm:grid-cols-[1fr_1fr_120px] gap-4">
            <Field
              label="Bairro"
              name="district"
              error={err.district}
              value={address.district}
              onChange={(e) => setAddress({ ...address, district: e.target.value })}
            />
            <Field
              label="Cidade"
              name="city"
              error={err.city}
              value={address.city}
              onChange={(e) => setAddress({ ...address, city: e.target.value })}
            />
            <label className="block text-sm font-semibold">
              Estado
              <select
                name="state"
                value={address.state}
                onChange={(e) => setAddress({ ...address, state: e.target.value })}
                className={`mt-1 w-full h-12 rounded-2xl border bg-rosewater px-3 ${err.state ? "border-pink" : "border-pink-soft"}`}
              >
                <option value="">UF</option>
                {BR_STATES.map((uf) => (
                  <option key={uf} value={uf}>{uf}</option>
                ))}
              </select>
              {err.state && <span className="block text-xs text-pink-deep mt-1 font-medium">{err.state}</span>}
            </label>
          </div>
        </fieldset>
      </div>

      <aside className="bg-white rounded-blob p-6 space-y-5 h-fit lg:sticky lg:top-28">
        <h2 className="font-display font-bold text-2xl">Resumo do pedido</h2>
        <ul className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {items.map((i) => (
            <li key={i.productId} className="flex gap-3 items-center">
              <ProductImage src={i.image} alt={i.name} name={i.name} className="size-14 rounded-xl shrink-0" sizes="56px" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold leading-tight line-clamp-2">{i.name}</p>
                <p className="text-xs text-ink-soft">{i.quantity} × {formatBRL(i.priceCents)}</p>
              </div>
              <p className="text-sm font-bold">{formatBRL(i.priceCents * i.quantity)}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-1.5 text-sm border-t border-pink-soft pt-4">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBRL(subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Frete</dt><dd>{shipping === 0 ? "Grátis" : formatBRL(shipping)}</dd></div>
          <div className="flex justify-between items-baseline pt-2">
            <dt className="font-bold">Total</dt>
            <dd className="text-right">
              <span className="font-display font-extrabold text-2xl">{formatBRL(total)}</span>
              <p className="text-xs text-ink-soft">{formatInstallments(total)}</p>
            </dd>
          </div>
        </dl>

        {err.form && (
          <p role="alert" className="rounded-2xl bg-blush text-pink-deep text-sm font-semibold p-3">{err.form}</p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full h-14 rounded-full bg-pink text-white font-extrabold text-base hover:bg-pink-deep shadow-pop disabled:opacity-60 inline-flex items-center justify-center gap-2"
        >
          <Lock className="size-4" />
          {pending ? "Criando seu pedido..." : "Ir para o pagamento"}
        </button>
        <p className="text-xs text-ink-soft text-center">
          {mode === "live"
            ? "Pagamento por Pix, processado com segurança pela Dotfy. O QR Code aparece na próxima tela."
            : "Pix, cartão em até 6x sem juros ou boleto, no checkout seguro da Dotfy."}
          {mode === "sandbox" && (
            <span className="block mt-1 text-pink-deep font-semibold">Ambiente de testes: nenhuma cobrança real.</span>
          )}
        </p>
        <Link href="/produtos" className="block text-center text-sm font-bold text-pink-deep hover:underline">
          Continuar comprando
        </Link>
      </aside>
    </form>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
};

function Field({ label, name, error, className = "", ...rest }: FieldProps) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input
        name={name}
        id={name}
        aria-invalid={!!error}
        className={`mt-1 w-full h-12 rounded-2xl border bg-rosewater px-4 font-normal focus:border-pink ${
          error ? "border-pink" : "border-pink-soft"
        } ${className}`}
        {...rest}
      />
      {error && <span className="block text-xs text-pink-deep mt-1 font-medium">{error}</span>}
    </label>
  );
}
