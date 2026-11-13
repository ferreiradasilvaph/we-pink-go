import { AppLink as Link } from "@pinkgo/shared/ui/components/AppLink";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-5">
      <p className="font-display font-extrabold text-8xl text-pink leading-none">404</p>
      <h1 className="font-display font-bold text-3xl">Essa página evaporou</h1>
      <p className="text-ink-soft">Como um body splash num dia de calor. Volte para a vitrine e escolha outro cheiro.</p>
      <Link href="/" className="inline-flex h-12 px-8 items-center rounded-full bg-pink text-white font-bold hover:bg-pink-deep">
        Ir para o início
      </Link>
    </div>
  );
}
