import type { ReactNode } from "react";
import { Page } from "./Shell";
import { Link, useLocation } from "../lib/router";
import { can, useSession, type Role, type User } from "../lib/platform";

/** UI gate only: the server enforces every permission independently. */
export function RequireRole({ role, children }: { role: Role; children: (user: User) => ReactNode }) {
  const { user, loaded } = useSession();
  const { path, search } = useLocation();
  if (!loaded) return <Page><p className="text-sm text-mist">Checking your access…</p></Page>;
  if (!user) return (
    <Page>
      <div className="panel mx-auto max-w-md p-6 text-center">
        <p className="eyebrow">Members area</p>
        <h1 className="display mt-2 text-2xl">Please sign in</h1>
        <p className="mt-2 text-sm text-mist">This part of Venus Tower is for {role === "ceo" ? "the CEO" : role === "employee" ? "Venus team members" : "clients and team members"}.</p>
        <Link to={`/login?next=${encodeURIComponent(path + search)}`} className="btn-primary mt-4">Sign in</Link>
      </div>
    </Page>
  );
  if (!can(user, role)) return (
    <Page>
      <div className="panel mx-auto max-w-md p-6 text-center">
        <p className="eyebrow text-red">Restricted</p>
        <h1 className="display mt-2 text-2xl">You don't have access here</h1>
        <p className="mt-2 text-sm text-mist">Your account role is <strong>{user.role}</strong>. {role === "ceo" ? "Only the CEO can open the Control Centre." : "Team areas need an employee invitation from the CEO."}</p>
        <Link to="/" className="btn-ghost mt-4">Back to the city</Link>
      </div>
    </Page>
  );
  return <>{children(user)}</>;
}
