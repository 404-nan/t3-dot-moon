import { createFileRoute } from "@tanstack/react-router";

import { MapPage } from "../components/captains/MapPage";

export const Route = createFileRoute("/_chat/map")({ component: MapPage });
