import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <AppHeader title="Page not found" />
      <main className="page flex flex-col items-center justify-center gap-4 text-center" id="main" tabIndex={-1}>
        <h1>Page not found</h1>
        <Button asChild><Link to="/"><ArrowLeft /> Back to recipes</Link></Button>
      </main>
    </>
  );
}
