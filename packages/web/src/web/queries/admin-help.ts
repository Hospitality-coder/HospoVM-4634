import { useMutation } from "@tanstack/react-query";
import { orpc } from "../lib/api";

export const useAskAdmin = () => useMutation(orpc.adminHelp.ask.mutationOptions());
