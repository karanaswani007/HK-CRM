import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "@/components/crm/landing";

export const Route = createFileRoute("/")({ component: Landing });
