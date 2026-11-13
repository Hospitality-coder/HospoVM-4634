export type SiteViewHandle = { goBack: () => void; reload: () => void };

export type SiteViewProps = {
  /** Website path, e.g. "/training" */
  path: string;
  token: string | null;
  /** Raw postMessage data from the page */
  onMessage: (data: string) => void;
  onState: (s: { loading: boolean; error?: string | null }) => void;
  /** Current website path and whether the page itself can go back */
  onUrl: (path: string, canGoBack: boolean) => void;
};
