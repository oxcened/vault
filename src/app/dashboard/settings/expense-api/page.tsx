"use client";

import { SettingsPageShell } from "../settings-page-shell";
import { format } from "date-fns";
import { ChevronDown, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/trpc/react";

const expenseExample =
  'curl -X POST https://your-vault.example/api/shortcuts/expenses \\\n  -H "Authorization: Bearer $VAULT_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"amount":12.50,"currency":"EUR","description":"Lunch"}\'';

export default function ExpenseApiSettingsPage() {
  const { data: tokens = [], isPending } =
    api.shortcutApiToken.getAll.useQuery();
  const utils = api.useUtils();
  const { confirm, modal } = useConfirmDelete();
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [newToken, setNewToken] = useState<string | null>(null);

  const create = api.shortcutApiToken.create.useMutation({
    onSuccess: ({ token }) => {
      setNewToken(token);
      setCreateOpen(false);
      setName("");
      void utils.shortcutApiToken.getAll.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const remove = api.shortcutApiToken.delete.useMutation({
    onSuccess: () => {
      toast.success("API key revoked.");
      void utils.shortcutApiToken.getAll.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const copyToken = async () => {
    if (!newToken) return;
    await navigator.clipboard.writeText(newToken);
    toast.success("API key copied.");
  };

  return (
    <>
      <SettingsPageShell showBackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Expense API</h1>
          <Button className="shrink-0" onClick={() => setCreateOpen(true)}>
            <Plus /> Create API key
          </Button>
        </div>

        <p className="text-sm text-muted-foreground">
          Log expenses in Vault from any tool that can send an HTTP request.
        </p>

        <Collapsible className="rounded-2xl border bg-card">
          <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5">
            How to use the API
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 px-4 pb-4 text-sm text-muted-foreground sm:px-5">
            <p>
              Create an API key and store it securely. Send a POST request to
              your Vault URL at <code>/api/shortcuts/expenses</code> with the
              key in the <code>Authorization</code> header.
            </p>
            <p>
              Replace the example URL and set VAULT_API_KEY to your saved key.
            </p>
            <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs text-foreground">
              <code>{expenseExample}</code>
            </pre>
            <p>
              Include <code>amount</code>, <code>currency</code>, and{" "}
              <code>description</code>. Optionally send an ISO 8601{" "}
              <code>timestamp</code> and an expense <code>category</code> by
              name or <code>categoryId</code>. Vault defaults to the current
              time and the Other &amp; Unexpected category.
            </p>
            <p>
              A successful request returns <code>ok: true</code> and the created
              transaction.
            </p>
          </CollapsibleContent>
        </Collapsible>

        <section>
          <div className="mb-3 px-1">
            <h2 className="font-semibold">Active API keys</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {tokens.length} {tokens.length === 1 ? "key" : "keys"}
            </p>
          </div>
          {isPending ? (
            <div className="h-24 animate-pulse rounded-xl border bg-muted/30" />
          ) : tokens.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
              No API keys yet.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border">
              {tokens.map((token) => (
                <div
                  key={token.id}
                  className="flex items-center gap-3 border-b p-4 last:border-b-0"
                >
                  <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{token.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Created {format(token.createdAt, "d MMM yyyy")} ·{" "}
                      {token.lastUsedAt
                        ? `last used ${format(token.lastUsedAt, "d MMM yyyy")}`
                        : "not used yet"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Revoke ${token.name}`}
                    onClick={() =>
                      confirm({
                        itemType: "API key",
                        itemName: token.name,
                        onConfirm: () => remove.mutate({ id: token.id }),
                      })
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </SettingsPageShell>

      <Dialog open={isCreateOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>
              Name the tool or automation that will use this key.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="expense-api-key-name">Name</Label>
            <Input
              id="expense-api-key-name"
              placeholder="Expense import script"
              value={name}
              maxLength={64}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && name.trim() && !create.isPending) {
                  create.mutate({ name: name.trim() });
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              disabled={!name.trim() || create.isPending}
              onClick={() => create.mutate({ name: name.trim() })}
            >
              Create API key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(newToken)} onOpenChange={() => setNewToken(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save your API key</DialogTitle>
            <DialogDescription>
              Vault shows this key only once. Store it securely and send it as a
              bearer token in the Authorization header.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              readOnly
              value={newToken ?? ""}
              className="font-mono text-xs"
            />
            <Button variant="outline" size="icon" onClick={copyToken}>
              <Copy className="size-4" />
              <span className="sr-only">Copy API key</span>
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setNewToken(null)}>I saved it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {modal}
    </>
  );
}
