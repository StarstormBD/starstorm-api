import { Bug } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Notice } from "./QueryView";

/** Keeps a bug on one page from blanking the whole app: the navigation and the badge stay. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice icon={<Bug aria-hidden />} title="This page ran into a problem">
        The other pages still work.{" "}
        <button type="button" className="link-button" onClick={() => this.setState({ failed: false })}>
          Try this one again
        </button>
      </Notice>
    );
  }
}
