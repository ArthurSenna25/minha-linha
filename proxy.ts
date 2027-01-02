import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtro rápido (só olha se o cookie existe). A checagem de verdade, com a
 * sessão no banco, é exigirSessao() em cada página protegida.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/inicio/:path*", "/linha/:path*", "/ajustes/:path*", "/empresas/:path*", "/pessoas/:path*", "/painel/:path*", "/gestao/:path*"],
};
