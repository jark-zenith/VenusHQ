import { Page } from "../components/Shell";
import { Link } from "../lib/router";
export default function NotFoundPage() {
  return (
    <Page>
      <p className="eyebrow">VenusHQ</p>
      <h1 className="display mt-2 text-3xl">This room doesn't exist</h1>
      <p className="mt-2 text-mist">The page you were looking for isn't in the building. Head back to reception or open the directory.</p>
      <div className="mt-6 flex gap-2"><Link to="/reception" className="btn-primary">Reception</Link><Link to="/directory" className="btn-ghost">Directory</Link></div>
    </Page>
  );
}
