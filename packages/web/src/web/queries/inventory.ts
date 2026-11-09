import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

const keys = [orpc.inventory.key(), orpc.dashboard.key()];
export const useInventory = (venueId: number) => useQuery(orpc.inventory.list.queryOptions({ input: { venueId } }));
export const useMovements = (venueId: number) => useQuery(orpc.inventory.movements.queryOptions({ input: { venueId } }));
export const useSuppliers = () => useQuery(orpc.inventory.suppliers.queryOptions());
export const useMoveStock = () => useAction(orpc.inventory.move.mutationOptions(), keys, "Stock updated");
export const useCountStock = () => useAction(orpc.inventory.count.mutationOptions(), keys, "Count saved");
export const useSetPar = () => useAction(orpc.inventory.setPar.mutationOptions(), keys, "Par updated");
export const useSaveItem = () => useAction(orpc.inventory.saveItem.mutationOptions(), keys, "Item saved");
export const useArchiveItem = () => useAction(orpc.inventory.archiveItem.mutationOptions(), keys, "Item archived");
export const useSaveSupplier = () => useAction(orpc.inventory.saveSupplier.mutationOptions(), keys, "Supplier saved");
export const useImportRows = () => useAction(orpc.inventory.importRows.mutationOptions(), keys, false);
