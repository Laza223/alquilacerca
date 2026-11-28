import type { Metadata } from "next";
import type { SearchParamsInput } from "@/modules/listings/filters";
import { ZonePage, zoneMetadata } from "../../zone-page";

type Props = {
  params: Promise<{ province: string; locality: string; segment: string; type: string }>;
  searchParams: Promise<SearchParamsInput>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  return zoneMetadata(await params, await searchParams);
}

export default async function Page({ params, searchParams }: Props) {
  return <ZonePage params={await params} searchParams={await searchParams} />;
}
