import { authed } from "@/server/http";
import { sessionHistory } from "@/server/services/workspace";

export const GET = authed(({ db, user }) => sessionHistory(db, user.id));
