// Provedor de e-mail transacional. O resto do sistema só conhece a interface EmailProvider:
// BrevoEmailProvider envia de verdade; MockEmailProvider só registra (testes e desenvolvimento).
//
// A chave (BREVO_API_KEY) só existe no servidor. Ela vai no header da requisição e é mascarada em
// qualquer mensagem de erro que saia daqui; nunca é gravada no banco nem em log.

export type EmailMessage = {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text: string;
  /** Etiqueta para relatórios da Brevo (order_confirmation, tracking_available, test). */
  tag?: string;
};

export type EmailSendResult = { messageId: string | null };

export interface EmailProvider {
  readonly name: string;
  /** Envia uma mensagem. Lança Error (sem dados sensíveis) se o provedor recusar ou estiver fora do ar. */
  send(message: EmailMessage): Promise<EmailSendResult>;
}

const BREVO_DEFAULT_URL = "https://api.brevo.com";
const DEFAULT_TIMEOUT_MS = 10000;

export type BrevoConfig = {
  apiKey: string;
  senderName: string;
  senderEmail: string;
  baseUrl?: string;
  timeoutMs?: number;
};

/** API transacional da Brevo: POST /v3/smtp/email com o header `api-key`. */
export class BrevoEmailProvider implements EmailProvider {
  readonly name = "brevo";
  constructor(private readonly config: BrevoConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const { apiKey, senderName, senderEmail } = this.config;
    const mask = (text: string) => text.split(apiKey).join("***");
    const base = (this.config.baseUrl || BREVO_DEFAULT_URL).replace(/\/$/, "");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(`${base}/v3/smtp/email`, {
        method: "POST",
        headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [message.to.name ? { email: message.to.email, name: message.to.name } : { email: message.to.email }],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
          ...(message.tag ? { tags: [message.tag] } : {}),
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (err) {
      const reason = err instanceof Error ? (err.name === "AbortError" ? "timeout" : err.message) : String(err);
      throw new Error(mask(`Brevo indisponível: ${reason}`));
    } finally {
      clearTimeout(timer);
    }

    const body = (await res.json().catch(() => null)) as { messageId?: string; message?: string; code?: string } | null;
    if (!res.ok) {
      const detail = [body?.code, body?.message].filter(Boolean).join(": ").slice(0, 300);
      throw new Error(mask(`Brevo respondeu HTTP ${res.status}${detail ? ` (${detail})` : ""}`));
    }
    return { messageId: body?.messageId ?? null };
  }
}

/** Provedor simulado: não envia nada. Guarda as mensagens em memória para os testes conferirem. */
export class MockEmailProvider implements EmailProvider {
  readonly name = "mock";
  readonly sent: EmailMessage[] = [];
  /** Quando definido, o próximo envio falha com esta mensagem (simula a Brevo fora do ar). */
  failWith: string | null = null;

  constructor(private readonly opts: { log?: boolean } = {}) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (this.failWith) throw new Error(this.failWith);
    this.sent.push(message);
    if (this.opts.log) console.log(`[email:mock] "${message.subject}" (não enviado: provedor simulado)`);
    return { messageId: `mock-${this.sent.length}` };
  }
}

let devMock: MockEmailProvider | null = null;

/**
 * Provedor configurado pelo ambiente:
 * - BREVO_API_KEY + BREVO_SENDER_EMAIL definidos → Brevo;
 * - fora de produção (ou EMAIL_PROVIDER=mock) → provedor simulado, nenhum e-mail real sai;
 * - produção sem configuração → null (e-mails desativados).
 */
export function getEmailProvider(): EmailProvider | null {
  if ((process.env.EMAIL_PROVIDER ?? "").toLowerCase() === "mock") {
    return (devMock ??= new MockEmailProvider({ log: true }));
  }
  const apiKey = (process.env.BREVO_API_KEY ?? "").trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL ?? "").trim();
  if (apiKey && senderEmail) {
    return new BrevoEmailProvider({
      apiKey,
      senderEmail,
      senderName: (process.env.BREVO_SENDER_NAME ?? "").trim() || process.env.NEXT_PUBLIC_STORE_NAME || "PinkGo",
      baseUrl: process.env.BREVO_API_URL,
    });
  }
  if (process.env.NODE_ENV !== "production") return (devMock ??= new MockEmailProvider({ log: true }));
  return null;
}
