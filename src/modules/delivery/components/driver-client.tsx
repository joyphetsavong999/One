"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Camera, MapPin, Phone, Play } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { compressImage } from "@/core/compress-image";
import { useT } from "@/core/i18n/client";
import { deliverStop, failStop, startTrip } from "@/modules/delivery/actions/trips";
import { mapsLink } from "@/modules/delivery/lib/trip";
import { StopIcon, statusVariant, type Stop, type Trip } from "./trip-card";

/** ໜ້າມືຖືຄົນຂັບ: ຖ້ຽວຂອງຕົນເອງ, ອອກເດີນທາງ, ສົ່ງແລ້ວ (+ຮູບ), ສົ່ງບໍ່ໄດ້ */
export function DriverClient({ active, done }: { active: Trip[]; done: Trip[] }) {
  const t = useT();
  return (
    <div className="mx-auto max-w-md space-y-4">
      {active.length === 0 && <p className="rounded-xl border p-8 text-center text-muted-foreground">{t.dlv.noTrips}</p>}
      {active.map((trip) => (
        <ActiveTrip key={trip.id} trip={trip} />
      ))}
      {done.length > 0 && (
        <>
          <h2 className="pt-2 font-semibold">{t.dlv.history}</h2>
          {done.map((trip) => (
            <div key={trip.id} className="flex items-center gap-2 rounded-xl border bg-card p-3 text-sm">
              <span className="font-mono">{trip.code}</span>
              <span className="text-muted-foreground">{format(new Date(trip.date), "dd/MM")}</span>
              <span className="ml-auto">{t.dlv.stops.replace("{n}", String(trip.stops.length))}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function ActiveTrip({ trip }: { trip: Trip }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-lg font-semibold">{trip.code}</span>
        <Badge variant={statusVariant[trip.status]}>{t.dlv[trip.status]}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        {trip.vehicle} · {t.dlv.stops.replace("{n}", String(trip.stops.length))}
      </p>
      {trip.status === "PLANNED" && (
        <Button
          className="h-12 w-full text-base"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await startTrip(trip.id);
              if (res.ok) router.refresh();
              else toast.error(res.error);
            })
          }
        >
          <Play className="size-5" />
          {t.dlv.start}
        </Button>
      )}
      <ol className="space-y-3">
        {trip.stops.map((s) => (
          <StopCard key={s.id} stop={s} />
        ))}
      </ol>
    </div>
  );
}

function StopCard({ stop }: { stop: Stop }) {
  const t = useT();
  const router = useRouter();
  const [mode, setMode] = useState<null | "ok" | "fail">(null);
  const [receiver, setReceiver] = useState("");
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <li className={`rounded-xl border p-3 ${stop.status === "PENDING" ? "" : "opacity-70"}`}>
      <div className="flex items-center gap-2">
        <StopIcon status={stop.status} />
        <span className="font-semibold">
          {stop.seq}. {stop.customer}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">{t.dlv[`s${stop.status}`]}</span>
      </div>
      {stop.address && <p className="mt-1 text-sm">{stop.address}</p>}
      <p className="text-xs text-muted-foreground">
        {stop.saleCode} · {stop.items.map((i) => `${i.name} ${i.qty} ${i.unit}`).join(", ")}
      </p>
      {stop.status === "PENDING" && (
        <>
          <div className="mt-2 flex gap-2">
            {stop.address && (
              <Button asChild variant="outline" size="sm" className="flex-1">
                <a href={mapsLink(stop.address)} target="_blank" rel="noreferrer">
                  <MapPin className="size-4" />
                  {t.dlv.navigate}
                </a>
              </Button>
            )}
            {stop.phone && (
              <Button asChild variant="outline" size="sm" className="flex-1">
                <a href={`tel:${stop.phone}`}>
                  <Phone className="size-4" />
                  {t.dlv.call}
                </a>
              </Button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button className="h-11" onClick={() => setMode("ok")}>
              <Camera className="size-4" />
              {t.dlv.markDelivered}
            </Button>
            <Button className="h-11" variant="outline" onClick={() => setMode("fail")}>
              {t.dlv.markFailed}
            </Button>
          </div>
        </>
      )}
      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {stop.seq}. {stop.customer} — {mode === "ok" ? t.dlv.markDelivered : t.dlv.markFailed}
            </DialogTitle>
          </DialogHeader>
          {mode === "ok" ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor={`rcv-${stop.id}`}>{t.dlv.receiver}</Label>
                <Input id={`rcv-${stop.id}`} value={receiver} onChange={(e) => setReceiver(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`photo-${stop.id}`}>{t.dlv.photo}</Label>
                <Input id={`photo-${stop.id}`} type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
              </div>
              <Button
                className="h-11 w-full"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const fd = new FormData();
                    fd.set("stopId", stop.id);
                    fd.set("receiverName", receiver);
                    if (photo) fd.set("photo", await compressImage(photo));
                    const res = await deliverStop(fd);
                    if (res.ok) {
                      toast.success(t.saveSuccess);
                      setMode(null);
                      router.refresh();
                    } else toast.error(res.error);
                  })
                }
              >
                {t.dlv.markDelivered}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor={`reason-${stop.id}`}>{t.dlv.reason}</Label>
                <Input id={`reason-${stop.id}`} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <Button
                className="h-11 w-full"
                variant="destructive"
                disabled={pending || !reason.trim()}
                onClick={() =>
                  startTransition(async () => {
                    const res = await failStop({ stopId: stop.id, reason });
                    if (res.ok) {
                      setMode(null);
                      router.refresh();
                    } else toast.error(res.error);
                  })
                }
              >
                {t.dlv.markFailed}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </li>
  );
}
