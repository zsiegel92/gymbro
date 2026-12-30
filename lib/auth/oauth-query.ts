export function oauthQuery(
  params: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries(params)) {
    for (const value of Array.isArray(values) ? values : [values]) {
      if (value !== undefined) query.append(key, value);
    }
  }
  return query.toString();
}
