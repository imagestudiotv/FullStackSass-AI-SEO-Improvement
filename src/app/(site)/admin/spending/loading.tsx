import { AdminListSkeleton } from "../_ui/states";

export default function Loading() {
  return <AdminListSkeleton rows={8} columns={4} withToolbar={false} />;
}
