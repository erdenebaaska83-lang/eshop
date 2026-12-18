// Layouts can't gate content (they render in parallel with the page): every account page calls requireUser() itself.
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 md:pt-14">{children}</div>;
}
