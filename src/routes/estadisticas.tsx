import { createFileRoute } from "@tanstack/react-router";
import { Workspace } from "@/components/racha/workspace";
export const Route = createFileRoute("/estadisticas")({
  head: () => ({
    meta: [
      { title: "Estadísticas de tu racha · Racha" },
      {
        name: "description",
        content:
          "Racha: registra tus decisiones, mide aciertos y fallos y contrasta tus pronósticos con evidencia.",
      },
      { property: "og:title", content: "Estadísticas de tu racha · Racha" },
      {
        property: "og:description",
        content: "Tu historial privado de decisiones y análisis estadístico en Racha.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <Workspace view="stats" />,
});
