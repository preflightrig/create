import { getCollection } from "astro:content";
import { newestFirst } from "../lib/dates";

export async function GET() {
  return Response.json(newestFirst(await getCollection("notes")).map(({ id, data }) => ({ id, title: data.title })));
}
