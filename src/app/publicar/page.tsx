import { CircleCheck, MessageCircle, Smartphone, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { HighlightBadge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { findCurrentListing } from "@/modules/listings/drafts";
import { founderSpotsLeft, lowestPublishedPrice } from "@/modules/payments/plan-view";
import { launchLabel } from "@/modules/payments/price-math";
import { readViewer } from "./_lib/context";

export const metadata: Metadata = {
  title: "Publicá tu alquiler",
  description:
    "Publicá tu propiedad en alquiler como dueño directo. Te escriben a tu WhatsApp, sin comisión.",
};

const BENEFITS = [
  {
    icon: UserRound,
    title: "Sin inmobiliarias en el medio",
    text: "Cada dueño firma que no es inmobiliaria, y las que se cuelan se dan de baja.",
  },
  {
    icon: MessageCircle,
    title: "Consultas que ya vieron tus requisitos",
    text: "Precio, expensas, garantías, ajuste y mascotas quedan claros antes de que te escriban.",
  },
  {
    icon: CircleCheck,
    title: "0% comisión para todos",
    text: "Acordás directo por WhatsApp con quien alquila, sin honorarios en el medio.",
  },
];

const STEPS = [
  "Cargá los datos y las fotos desde el celular. Tarda unos minutos.",
  "Mirá cómo queda tu aviso antes de publicarlo.",
  "Pagá y tu aviso sale publicado. Las consultas te llegan por WhatsApp.",
];

const FAQ = [
  {
    question: "¿Cuánto cuesta publicar?",
    answer:
      "Publicar tiene un costo único por aviso, sin suscripción. Ves el precio al final, con tu aviso ya armado, y no se cobra nada hasta que pagás.",
  },
  {
    question: "¿Me cobran si mi aviso queda en revisión?",
    answer: "No. Si tu aviso necesita una revisión, no se cobra nada.",
  },
  {
    question: "¿Se ve mi dirección o mi teléfono?",
    answer:
      "No. El aviso muestra una zona aproximada, salvo que elijas mostrar la dirección exacta. Tu número no aparece en la página: los interesados te escriben por WhatsApp desde el botón del aviso.",
  },
  {
    question: "¿Puedo publicar si soy inmobiliaria?",
    answer: "No. AlquilaCerca es solo para dueños que alquilan sus propias propiedades.",
  },
];

const LINK_NOTICES: Record<string, string> = {
  vencido: "El enlace venció o ya no sirve. Si tenías un aviso empezado, lo encontrás abajo.",
  "otra-cuenta":
    "Ese enlace es de otra cuenta. Ingresá con el email al que te llegó para seguir con ese aviso.",
};

/**
 * P-20: qué se consigue, cómo funciona, el precio ("desde $X" y el descuento de estreno de la
 * localidad del borrador, si hay precios cargados) y preguntas frecuentes.
 */
export default async function PublishStartPage({
  searchParams,
}: {
  searchParams: Promise<{ enlace?: string }>;
}) {
  const { enlace } = await searchParams;
  const { viewer } = await readViewer();
  const db = getDb();
  const current = await findCurrentListing(db, viewer);
  const notice = enlace ? LINK_NOTICES[enlace] : undefined;
  const [fromPrice, founder] = await Promise.all([
    lowestPublishedPrice(db),
    current?.localityId ? founderSpotsLeft(db, current.localityId) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-10 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-2.5">
        <p className="type-eyebrow text-primary">Dueño directo</p>
        <h1 className="type-display text-balance text-text">
          Alquilá tu propiedad sin inmobiliarias llamándote
        </h1>
        <p className="type-body text-text-muted">
          Publicás tus condiciones claras desde el celular y recibís consultas reales directo en tu
          WhatsApp.
        </p>
      </header>

      {notice ? (
        <Alert variant="info">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {current ? (
          <>
            <Button asChild block>
              <Link href="/publicar/continuar">Seguir con mi aviso</Link>
            </Button>
            <Button asChild variant="secondary" block>
              <Link href="/publicar/tipo?nuevo=1">Empezar otro aviso</Link>
            </Button>
          </>
        ) : (
          <>
            <Button asChild block>
              <Link href="/publicar/tipo">Armar mi aviso gratis</Link>
            </Button>
            <p className="text-center type-caption font-normal text-text-muted">
              Ves cómo queda antes de elegir plan
              {fromPrice !== null ? ` (desde ${formatMoney(fromPrice)})` : ""}.
            </p>
          </>
        )}
      </div>

      <ul className="flex flex-col gap-4">
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-text shadow-2xs">
              <Icon className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-medium text-text">{title}</p>
              <p className="type-small text-text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ul>

      <section aria-labelledby="como-funciona" className="flex flex-col gap-4">
        <h2 id="como-funciona" className="type-h2 text-text">
          Cómo funciona
        </h2>
        <ol className="flex flex-col gap-3">
          {STEPS.map((text, index) => (
            <li key={text} className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-text font-semibold text-white tabular-nums">
                {index + 1}
              </span>
              <p className="pt-1 text-text">{text}</p>
            </li>
          ))}
        </ol>
        <p className="flex items-center gap-2 type-small text-text-muted">
          <Smartphone className="size-4 shrink-0" aria-hidden />
          Todo se hace desde el celular.
        </p>
      </section>

      <section
        aria-labelledby="precio"
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-card"
      >
        <h2 id="precio" className="type-h3 text-text">
          Precio
        </h2>
        {fromPrice !== null ? (
          <>
            <p className="text-text">
              Desde{" "}
              <span className="font-semibold tabular-nums" data-testid="from-price">
                {formatMoney(fromPrice)}
              </span>
              , con un pago único por aviso y sin suscripción. Ves el precio final al terminar, con
              tu aviso ya armado, y no se cobra nada hasta que pagás.
            </p>
            {founder && founder.available > 0 ? (
              <div className="flex flex-col gap-2 pt-2">
                <HighlightBadge label={launchLabel(founder.discountPercent)} />
                <p className="type-small text-text tabular-nums" data-testid="founder-spots">
                  {founder.available === 1
                    ? `Queda 1 lugar con descuento en ${founder.localityName}.`
                    : `Quedan ${founder.available} lugares con descuento en ${founder.localityName}.`}{" "}
                  Es para los primeros avisos de cada localidad, uno por persona.
                </p>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-text">
            Publicar tiene un costo único por aviso, sin suscripción. Ves el precio al final, con tu
            aviso ya armado, y no se cobra nada hasta que pagás.
          </p>
        )}
      </section>

      <section aria-labelledby="preguntas" className="flex flex-col gap-3">
        <h2 id="preguntas" className="type-h2 text-text">
          Preguntas frecuentes
        </h2>
        <div className="flex flex-col">
          {FAQ.map((item) => (
            <details key={item.question} className="group border-b border-border">
              <summary className="flex min-h-12 cursor-pointer items-center py-3 font-medium text-text">
                {item.question}
              </summary>
              <p className="pb-4 text-text-muted">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
