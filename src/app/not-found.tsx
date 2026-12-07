import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="bg-brand-wash flex min-h-dvh flex-col">
      <header className="pt-safe mx-auto flex h-16 w-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="TripSplit home" className="-ml-1 rounded-md p-1">
          <Logo />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="flex max-w-md flex-col items-center text-center animate-fade-up">
          <div className="relative size-44 sm:size-52">
            <Image
              src="/images/empty-route.png"
              alt="A map with a dotted route that trails off"
              fill
              sizes="208px"
              className="object-contain"
            />
          </div>
          <p className="mt-4 text-sm font-bold uppercase tracking-wider text-primary">Error 404</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">This stop isn&apos;t on the route</h1>
          <p className="mt-3 text-pretty text-muted-foreground">
            The page you&apos;re looking for doesn&apos;t exist, or the link has expired. If someone shared an invite,
            ask them for a fresh link.
          </p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button asChild size="lg">
              <Link href="/trips">Go to your trips</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/">Back to home</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
