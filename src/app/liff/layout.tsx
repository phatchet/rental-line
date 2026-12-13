export default function LiffLayout({ children }: LayoutProps<"/liff">) {
  return <main className="mx-auto w-full max-w-md px-4 py-6">{children}</main>;
}
