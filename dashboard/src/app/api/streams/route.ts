import { NextResponse } from "next/server";
import { getUpcomingSessions, evaluateSessionStatus } from "@/lib/sessionSchedule";

export const dynamic = "force-dynamic";

export interface StreamSource {
	label: string;
	url: string;
}

export type StreamChannelKey =
	| "FOX"
	| "DISNEY"
	| "DAZN"
	| "F1TV"
	| "COLAPINTO"
	| "GENERAL"
	| "SPORTV";

// 🔒 Catálogo servido únicamente desde el servidor cuando hay una sesión oficial activa
const STREAMS_CHANNELS: Record<StreamChannelKey, StreamSource[]> = {
	FOX: [
		{ label: "Servidor 1 (StreamXHD .sbs)", url: "https://streamxhd.sbs/live1.php?stream=fox1ar" },
		// [TEMPORAL] Deshabilitados temporalmente
		// { label: "Servidor 2 (StreamXHD .st)", url: "https://streamxhd.st/live1.php?stream=fox1ar" },
		// { label: "Servidor 3 (StreamXHD .click)", url: "https://streamxhd.click/live1.php?stream=fox1ar" },
		// { label: "Servidor 4 (StreamTP)", url: "https://streamtp99a.sbs/global1.php?stream=fox1ar" },
		{ label: "Servidor 2 (DaddyLive)", url: "https://thedaddy.pk/stream/stream-787.php" },
		// { label: "Servidor 6 (Respaldo)", url: "https://la18hd.su/vivo/canales.php?stream=foxsports" },
	],
	DISNEY: [
		{ label: "Servidor 1 (Disney+)", url: "https://streamxhd1.com/live1.php?stream=disney16" },
		{ label: "Race Hub", url: "https://streamxhd1.com/live1.php?stream=disney17" },
		// [TEMPORAL] Deshabilitados temporalmente
		// { label: "Race Hub (Anterior)", url: "https://streamxhd.sbs/live1.php?stream=disney5" },
		// { label: "Servidor 1 (StreamXHD .sbs)", url: "https://streamxhd.sbs/live1.php?stream=disney4" },
		// { label: "Servidor 2 (StreamXHD .st)", url: "https://streamxhd.st/live1.php?stream=disney4" },
		// { label: "Servidor 3 (StreamXHD .click)", url: "https://streamxhd.click/live1.php?stream=disney4" },
		// { label: "Servidor 4 (StreamTP)", url: "https://streamtp99a.sbs/global1.php?stream=disney8" },
		// { label: "Servidor 5 (DaddyLive)", url: "https://daddylive.mov/player/embed.php?id=d34b8" },
	],
	DAZN: [
		{ label: "Servidor 1 (StreamXHD .sbs)", url: "https://streamxhd.sbs/live1.php?stream=daznf1" },
		// [TEMPORAL] Deshabilitados temporalmente
		// { label: "Servidor 2 (StreamXHD .st)", url: "https://streamxhd.st/live1.php?stream=daznf1" },
		// { label: "Servidor 3 (StreamXHD .click)", url: "https://streamxhd.click/live1.php?stream=daznf1" },
		// { label: "Servidor 4 (StreamTP)", url: "https://streamtp99a.sbs/global1.php?stream=daznf1" },
		// { label: "Servidor 5 (Respaldo)", url: "https://streamtp99a.sbs/global1.php?channel=daznf1" },
	],
	F1TV: [
		{ label: "Servidor 1 (F1 Oficial HD 1080p)", url: "https://weellz.live/beta?stream=gebdacefgfacieee" },
		// [TEMPORAL] Deshabilitado temporalmente
		// { label: "Servidor 2 (DaddyLive F1)", url: "https://thedaddy.pk/stream/stream-787.php" },
	],
	COLAPINTO: [
		{ label: "Servidor 1 (StreamXHD1)", url: "https://streamxhd1.com/live1.php?stream=disney19" },
		// [TEMPORAL] Deshabilitados temporalmente
		// { label: "Servidor 1 (StreamXHD .sbs)", url: "https://streamxhd.sbs/live1.php?stream=disney6" },
		// { label: "Servidor 2 (StreamXHD .st)", url: "https://streamxhd.st/live1.php?stream=disney6" },
		// { label: "Servidor 3 (StreamXHD .click)", url: "https://streamxhd.click/live1.php?stream=disney6" },
	],
	GENERAL: [
		// [TEMPORAL] Deshabilitados / movido temporalmente
		// { label: "ESPN 2", url: "https://streamxhd.sbs/live1.php?stream=espn2" },
		// { label: "Race Hub", url: "https://streamxhd.sbs/live1.php?stream=disney5" },
		{ label: "Cámara On Board", url: "https://streamxhd.sbs/live1.php?stream=disney8" },
	],
	SPORTV: [
		{ label: "Servidor 1 (StreamXHD .sbs)", url: "https://streamxhd.sbs/live1.php?stream=sporttvbr3" },
		// [TEMPORAL] Deshabilitados temporalmente
		// { label: "Servidor 2 (StreamXHD .st)", url: "https://streamxhd.st/live1.php?stream=sporttvbr3" },
		// { label: "Servidor 3 (StreamXHD .click)", url: "https://streamxhd.click/live1.php?stream=sporttvbr3" },
	],
};

const NO_STORE_HEADERS = {
	"Cache-Control": "no-store, no-cache, must-revalidate",
};

async function isBackendTelemetryLive(): Promise<boolean> {
	const liveUrl = process.env.NEXT_PUBLIC_LIVE_URL || "https://blackbox-f1-production.up.railway.app";
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), 4000);
	try {
		const res = await fetch(`${liveUrl}/api/current`, {
			cache: "no-store",
			signal: controller.signal,
		});
		if (!res.ok) return false;
		const data = await res.json();
		const sessionName = data?.SessionInfo?.Name;
		const archiveStatus = data?.SessionInfo?.ArchiveStatus?.Status;
		const hbUtc = data?.Heartbeat?.Utc;
		const isRecent = Boolean(hbUtc && Math.abs(Date.now() - new Date(hbUtc).getTime()) < 8 * 60 * 1000);
		return Boolean(sessionName && sessionName !== "None" && archiveStatus !== "Complete" && isRecent);
	} catch {
		return false;
	} finally {
		clearTimeout(timeoutId);
	}
}

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);

	// Solo en desarrollo local se permite abrir canales para pruebas de UI
	if (process.env.NODE_ENV === "development" && searchParams.get("dev_bypass") === "1") {
		return NextResponse.json(
			{ unlocked: true, channels: STREAMS_CHANNELS },
			{ status: 200, headers: NO_STORE_HEADERS }
		);
	}

	const [sessions, backendLive] = await Promise.all([
		getUpcomingSessions().catch(() => []),
		isBackendTelemetryLive(),
	]);

	const scheduleStatus = evaluateSessionStatus(sessions);
	const isUnlocked = Boolean(scheduleStatus.isLiveWindow || backendLive);

	if (!isUnlocked) {
		return NextResponse.json(
			{ unlocked: false, channels: {} },
			{ status: 403, headers: NO_STORE_HEADERS }
		);
	}

	return NextResponse.json(
		{ unlocked: true, channels: STREAMS_CHANNELS },
		{ status: 200, headers: NO_STORE_HEADERS }
	);
}
