const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/i;

function normalizeDoi(value) {
  return decodeURIComponent(String(value || ""))
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[\s.,;]+$/g, "");
}

function countryName(code) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

async function lookupOpenAlex(doi) {
  const response = await fetch(`https://api.openalex.org/works/doi:${encodeURIComponent(doi)}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "PublicationDashboard/1.0",
    },
  });
  if (!response.ok) throw new Error(`OpenAlex returned ${response.status}`);
  const work = await response.json();
  const aggregate = new Map();

  for (const authorship of work.authorships || []) {
    const authorCodes = new Set();
    for (const institution of authorship.institutions || []) {
      const code = String(institution.country_code || "").toUpperCase();
      if (!/^[A-Z]{2}$/.test(code)) continue;
      if (!aggregate.has(code)) aggregate.set(code, { code, name: countryName(code), authorCount: 0, institutions: new Set() });
      if (institution.display_name) aggregate.get(code).institutions.add(institution.display_name);
      authorCodes.add(code);
    }
    for (const code of authorCodes) aggregate.get(code).authorCount += 1;
  }

  return {
    doi,
    title: work.title || "",
    source: "openalex",
    countries: [...aggregate.values()].map((country) => ({
      ...country,
      institutions: [...country.institutions].sort(),
    })),
  };
}

export default async (request) => {
  const url = new URL(request.url);
  const doi = normalizeDoi(url.searchParams.get("doi"));
  if (!DOI_PATTERN.test(doi) || doi.length > 220) {
    return new Response(JSON.stringify({ error: "A valid DOI is required." }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  try {
    const result = await lookupOpenAlex(doi);
    return new Response(JSON.stringify(result), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ doi, countries: [], source: "unavailable", error: String(error.message || error) }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=900, s-maxage=3600",
      },
    });
  }
};
