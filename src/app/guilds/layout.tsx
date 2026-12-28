import { SectionNav } from "@/components/portal/portal-nav";

// The same row of pages on every page of the section, so its neighbours are one click away.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SectionNav section="/players" />
      {children}
    </>
  );
}
