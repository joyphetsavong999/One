import { APPS, type AppKey } from "@/core/apps";

/** ທຸກແອັບ ຕາມລຳດັບໃນ launcher (ໃຊ້ສ້າງຕາຕະລາງສິດ ແລະ validate input) */
export const APP_KEYS = APPS.map((a) => a.key) as [AppKey, ...AppKey[]];
