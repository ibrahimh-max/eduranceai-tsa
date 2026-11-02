import { ChevronDown, Menu } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { LandingSound } from "./LandingSound";
import { HoverAction } from "./HoverAction";
import { ONBOARDING_ENTRY_PATH } from "@/modules/onboarding/flow";
import { PLAYLAB_URL } from "@/lib/playlab";
export function LandingNav() {
  return (
    <header className="edu-nav-wrap">
      <nav className="edu-nav" aria-label="Main navigation">
        <Link to="/welcome" className="edu-brand edu-brand--official" aria-label="Edurance AI home">
          <img
            src="/edurance-official-logo-dark.webp"
            alt="Edurance AI"
            width="200"
            height="58"
            decoding="async"
          />
        </Link>
        <div className="edu-nav-links">
          {/* The Play Lab app, not a section of this page: a plain link, same tab. */}
          <a href={PLAYLAB_URL} data-edu-sound="action">
            The learning lab
          </a>
          <details className="edu-nav-dropdown">
            <summary>
              Learning <ChevronDown size={13} />
            </summary>
            <div>
              <a href="#features" data-edu-sound="action">
                Grades 6–10 · Learning collection
              </a>
              <a href="#reading" data-edu-sound="action">
                Ages 5+ · Reading practice
              </a>
            </div>
          </details>
          <a href="#progress" data-edu-sound="action">
            Progress
          </a>
          <Link to="/login" data-edu-sound="action">
            Login
          </Link>
        </div>
        <div className="edu-nav-actions">
          <LandingSound />
          <HoverAction
            to={ONBOARDING_ENTRY_PATH}
            className="lab-hover-action--nav"
            data-edu-sound="instant"
            text="Start free"
          />
        </div>
        <details className="edu-nav-mobile">
          <summary aria-label="Open navigation menu">
            <Menu size={22} />
          </summary>
          <div>
            <a href={PLAYLAB_URL} data-edu-sound="action">
              The learning lab
            </a>
            <a href="#features" data-edu-sound="action">
              Learning collection
            </a>
            <a href="#progress" data-edu-sound="action">
              Progress
            </a>
            <a href="#reading" data-edu-sound="action">
              Reading practice
            </a>
            <Link to="/login" data-edu-sound="action">
              Login
            </Link>
          </div>
        </details>
      </nav>
    </header>
  );
}
