// Prisma Decimal/Date ส่งเข้า client component ตรงๆ ไม่ได้ — แปลงเป็น string ผ่าน JSON
// (Decimal มี toJSON → string, Date → ISO string อยู่แล้ว)
export function serialize<T>(value: T): Serialized<T> {
  return JSON.parse(JSON.stringify(value));
}

export type Serialized<T> = T extends Date
  ? string
  : T extends { toFixed: (n?: number) => string; toNumber: () => number }
    ? string
    : T extends Array<infer U>
      ? Array<Serialized<U>>
      : T extends object
        ? { [K in keyof T]: Serialized<T[K]> }
        : T;
