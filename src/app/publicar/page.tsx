import { CircleCheck, MessageCircle, Smartphone, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { JsonLd } from "@/components/seo/json-ld";
import { HighlightBadge } from "@/components/ui/badge";
import { guidePath } from "@/content/guides";
import { formatMoney } from "@/lib/money";
import { faqJsonLd, MAIN_ZONE, pageRobots } from "@/lib/seo";
import { findCurrentListing, isResumable, needsLoginToContinue } from "@/modules/listings/drafts";
import { founderSpotsLeft, lowestPublishedPrice } from "@/modules/payments/plan-view";
import { readViewer } from "./_lib/context";

// Textos en borrador: los aprueba Lazar (docs/designs/seo.md, "Título y descripción").
export const metadata: Metadata = {
  title: "Publicá tu alquiler sin inmobiliaria, dueño directo",
  description: `Publicá tu casa, departamento o local en alquiler como dueño directo en ${MAIN_ZONE}. Las consultas te llegan por WhatsApp, sin inmobiliarias.`,
  alternates: { canonical: "/publicar" },
  robots: pageRobots(true),
};

const BENEFITS = [
  {
    icon: UserRound,
    title: "Sin inmobiliarias en el medio",
    text: "Revisamos que publique el dueño real. Si se cuela una inmobiliaria, la borramos.",
  },
  {
    icon: MessageCircle,
    title: "Consultas que ya vieron tus requisitos",
    text: "Precio, expensas, garantías, ajuste y mascotas quedan claros antes de que te escriban.",
  },
  {
    icon: CircleCheck,
    title: "Hablás directo con quien alquila",
    text: "Las consultas te llegan por WhatsApp y lo acordás vos, sin intermediarios.",
  },
];

const STEPS = [
  "Cargá los datos y las fotos desde el celular. Tarda unos minutos.",
  "Mirá cómo queda tu publicación antes de publicarla.",
  "Publicala y sale al aire al instante. Las consultas te llegan por WhatsApp.",
];

const FAQ = [
  {
    question: "¿Cuánto cuesta publicar?",
    answer:
      "Publicar tiene un costo único por publicación, sin suscripción. Ves el precio al final, con tu publicación ya armada, y no se cobra nada hasta que pagás.",
  },
  {
    question: "¿Tengo que esperar a que la revisen?",
    answer:
      "No. Sale al aire apenas la publicás. Podemos revisarla después y darla de baja si no cumple las reglas.",
  },
  {
    question: "¿Se ve mi dirección o mi teléfono?",
    answer:
      "No. La publicación muestra una zona aproximada, salvo que elijas mostrar la dirección exacta. Tu número no aparece en la página: los interesados te escriben por WhatsApp desde el botón de la publicación.",
  },
  {
    question: "¿Puedo publicar si soy inmobiliaria?",
    answer: "No. AlquilaCerca es solo para dueños que alquilan sus propias propiedades.",
  },
];

const LINK_NOTICES: Record<string, string> = {
  vencido:
    "El enlace venció o ya no sirve. Si tenías una publicación empezada, la encontrás abajo.",
  "otra-cuenta":
    "Ese enlace es de otra cuenta. Ingresá con el email al que te llegó para seguir con esa publicación.",
};

/**
 * P-20: qué se consigue, cómo funciona, el precio ("desde $X" y el regalo de estreno de la
 * localidad del borrador, si queda) y preguntas frecuentes.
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
  // Una ya publicada no tiene nada que "seguir"; una con la sesión vencida, sí.
  const resumable =
    (current !== null && isResumable(current)) || (await needsLoginToContinue(db, viewer));
  const [fromPrice, founder] = await Promise.all([
    lowestPublishedPrice(db),
    current?.localityId ? founderSpotsLeft(db, current.localityId) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-10 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-2.5">
        <p className="type-eyebrow text-primary">Dueño directo</p>
        <h1 className="type-display text-balance text-text">
          Alquilá tu propiedad directo, sin inmobiliarias
        </h1>
        <p className="type-body text-text-muted">
          Cargá los datos y las fotos desde el celular y recibí las consultas directo en tu
          WhatsApp.
        </p>
      </header>

      {notice ? (
        <Alert variant="info">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {resumable ? (
          <>
            <Button asChild block>
              <Link href="/publicar/continuar">Seguir con mi publicación</Link>
            </Button>
            <Button asChild variant="secondary" block>
              <Link href="/publicar/tipo?nuevo=1">Empezar otra publicación</Link>
            </Button>
          </>
        ) : (
          <>
            <Button asChild block>
              <Link href="/publicar/tipo">Publicar mi propiedad</Link>
            </Button>
            <p className="text-center type-caption font-normal text-text-muted">
              Cargás los datos sin costo y pagás recién cuando la publicás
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
              , con un pago único por publicación y sin suscripción. Ves el precio final al
              terminar, con tu publicación ya armada, y no se cobra nada hasta que pagás.
            </p>
            {founder && founder.available > 0 ? (
              <div className="flex flex-col gap-2 pt-2">
                <HighlightBadge label="Regalo de estreno" />
                <p className="type-small text-text tabular-nums" data-testid="founder-spots">
                  {founder.available === 1
                    ? `Queda 1 publicación gratis en ${founder.localityName}.`
                    : `Quedan ${founder.available} publicaciones gratis en ${founder.localityName}.`}{" "}
                  Son las primeras de cada localidad, por 90 días, una por persona.
                </p>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-text">
            Publicar tiene un costo único por publicación, sin suscripción. Ves el precio al final,
            con tu publicación ya armada, y no se cobra nada hasta que pagás.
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
        <p className="type-small text-text-muted">
          ¿Es tu primera vez alquilando por tu cuenta? Leé la guía{" "}
          <Link
            href={guidePath("publicar-alquiler-sin-inmobiliaria")}
            className="text-primary underline underline-offset-4"
          >
            Cómo publicar tu alquiler sin inmobiliaria
          </Link>
          .
        </p>
      </section>
      <JsonLd data={faqJsonLd(FAQ)} />
    </div>
  );
}
