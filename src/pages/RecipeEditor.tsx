import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { RecipeForm } from "@/components/RecipeForm";
import { getRecipe } from "@/lib/storage";

export default function RecipeEditor() {
  const { id } = useParams();
  const [recipe] = useState(() => id === "new" ? undefined : getRecipe(id));
  if (id !== "new" && !recipe) return <Navigate to="/" replace />;
  return <RecipeForm recipe={recipe} />;
}
