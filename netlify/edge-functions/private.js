// Closed until the site owner configures a separate preview password.
// Never use a GitHub, workspace or provider password here.
export default async function guard(request, context) {
  const password = Netlify.env.get("PREVIEW_PASSWORD");
  const headers = { "Cache-Control": "private, no-store" };
  if (!password || password.length < 24) {
    return new Response("Private deployment. Access is disabled.", {
      status: 403,
      headers,
    });
  }
  const expected = "Basic " + btoa("owner:" + password);
  const auth = request.headers.get("authorization") || "";
  let diff = expected.length ^ auth.length;
  for (let i = 0; i < expected.length; i++)
    diff |= expected.charCodeAt(i) ^ auth.charCodeAt(i);
  if (diff)
    return new Response("Private deployment.", {
      status: 401,
      headers: {
        ...headers,
        "WWW-Authenticate": 'Basic realm="Private preview"',
      },
    });
  if (new URL(request.url).pathname === "/state") {
    return Response.json({ preview: true }, { headers });
  }
  return context.next();
}
