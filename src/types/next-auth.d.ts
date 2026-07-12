import "next-auth";
import "next-auth/jwt";

export type AppRole = "OWNER" | "ADMIN" | "STAFF";

declare module "next-auth" {
  interface User {
    role: AppRole;
    username: string;
  }
  interface Session {
    user: {
      id: string;
      name: string;
      role: AppRole;
      username: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: AppRole;
    username: string;
  }
}
