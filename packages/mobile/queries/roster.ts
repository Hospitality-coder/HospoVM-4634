import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/api";

/** The signed-in person's published shifts for the next 14 days. */
export const useMyShifts = (enabled = true) => useQuery({ ...orpc.roster.mine.queryOptions(), enabled });
