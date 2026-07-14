import { Skeleton } from "@/components/ui/skeleton";

// skeleton ระหว่างโหลดข้อมูลของทุกหน้าในกลุ่ม (app)
export default function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-7 w-40" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="ml-auto h-9 w-20" />
      </div>
      <div className="space-y-2 rounded-lg border p-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}
