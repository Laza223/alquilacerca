/** P-04 Ficha. La ruta valida el código y llama a la lectura pública. */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { ListingDetail } from "@/components/listing/listing-detail";
import { ViewTracker } from "@/components/listing/view-tracker";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import {
  breadcrumbJsonLd,
  listingDescription,
  listingJsonLd,
  listingShareImagePath,
  listingTitle,
  pageRobots,
  SHARE_IMAGE_SIZE,
  shareImageVersion,
  type Crumb,
} from "@/lib/seo";
import { parseListingCode } from "@/lib/slugs";
import { zonePath } from "@/modules/listings/filters";
import { PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";
import { catalog, type PublicListingDetail } from "@/modules/listings/public";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const code = parseListingCode(slug);
  return code === null ? null : catalog.listingPage(code);
}

function crumbsFor(listing: PublicListingDetail): Crumb[] {
  const base = { provinceSlug: listing.zone.provinceSlug, localitySlug: listing.zone.localitySlug };
  const crumbs: Crumb[] = [
    { name: "Inicio", path: "/" },
    { name: listing.zone.localityName, path: zonePath(base)! },
  ];
  if (listing.zone.neighborhoodSlug && listing.zone.neighborhoodName) {
    crumbs.push({
      name: listing.zone.neighborhoodName,
      path: zonePath({ ...base, neighborhoodSlug: listing.zone.neighborhoodSlug })!,
    });
  }
  crumbs.push({
    name: PROPERTY_TYPE_LABELS[listing.propertyType].plural,
    path: zonePath({
      ...base,
      neighborhoodSlug: listing.zone.neighborhoodSlug ?? undefined,
      propertyType: listing.propertyType,
    })!,
  });
  return crumbs;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load((await params).slug);
  if (!page) return { title: "No encontramos esta propiedad", robots: pageRobots(false) };
  if (page.state === "gone") {
    return { title: "Esta propiedad ya no está disponible", robots: pageRobots(false) };
  }
  const { listing } = page;
  const title = listingTitle(listing);
  const description = listingDescription(listing);
  const image = {
    url: listingShareImagePath(listing.code, shareImageVersion(listing)),
    ...SHARE_IMAGE_SIZE,
    type: "image/jpeg",
    alt: title,
  };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: listing.path },
    robots: pageRobots(true),
    openGraph: {
      type: "website",
      title,
      description,
      url: listing.path,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ListingPage({ params }: Props) {
  await connection();
  const { slug } = await params;
  const page = await load(slug);
  if (!page || page.state === "gone") notFound();

  const { listing } = page;
  // La parte de texto es descriptiva: si cambió, la dirección vieja lleva a la nueva.
  if (`/propiedad/${slug}` !== listing.path) permanentRedirect(listing.path);

  const [nearbyFeatured, similar] = await Promise.all([
    catalog.nearbyFeatured(listing.code, listing.zone),
    page.state === "rented"
      ? catalog.similar(listing.zone, listing.propertyType, listing.code)
      : Promise.resolve([]),
  ]);
  const crumbs = crumbsFor(listing);

  return (
    <>
      <div className="mx-auto w-full max-w-content px-4 pt-2">
        <Breadcrumbs crumbs={crumbs} />
      </div>
      <ListingDetail listing={listing} nearbyFeatured={nearbyFeatured} similar={similar} />
      <JsonLd data={[listingJsonLd(listing), breadcrumbJsonLd(crumbs)]} />
      {page.state === "visible" && <ViewTracker code={listing.code} />}
    </>
  );
}
