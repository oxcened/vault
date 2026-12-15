"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Copy, Trash2 } from "lucide-react";
import { api } from "~/trpc/react";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Button } from "~/components/ui/button";
import {
  Tooltip as UiTooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "~/components/ui/tooltip";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "~/components/ui/select";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { cn } from "~/lib/utils";
import { Skeleton } from "~/components/ui/skeleton";
import { makeScenario, newId, n } from "./scenario";
import { ScenarioForm } from "./scenario-form";
import { SimulationResults } from "./simulation-results";
import { useScenarios } from "./use-scenarios";

export default function FirePage() {
  const { data, isPending, isError } = api.dashboard.getSummary.useQuery(
    undefined,
    { refetchOnMount: "always" },
  );
  const { data: session } = useSession();
  const [mobileView, setMobileView] = useState("projection");
  const {
    isLoaded,
    scenarios,
    setScenarios,
    selected,
    setSelected,
    compare,
    setCompare,
    scenario: s,
    update,
  } = useScenarios(session?.user?.id, data);
  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <header className="flex min-h-16 items-center">
          <SidebarTrigger />
        </header>
        <div className="space-y-4 sm:pt-3">
          {isError ? (
            <div className="rounded-2xl border bg-card px-4 py-6 sm:px-5">
              <h1 className="text-sm font-semibold">Financial independence</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Could not load your financial data.
              </p>
            </div>
          ) : isPending || !isLoaded || !s ? (
            <Skeleton
              className="h-96 w-full rounded-2xl"
              role="status"
              aria-label="Loading financial independence"
            />
          ) : (
            <Tabs
              value={mobileView}
              onValueChange={setMobileView}
              className="space-y-4"
            >
              <section
                aria-labelledby="fire-heading"
                className="rounded-2xl border bg-card p-4 sm:p-5"
              >
                <h1 id="fire-heading" className="text-sm font-semibold">
                  Financial independence
                </h1>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="min-w-28 flex-1 space-y-1 sm:max-w-xs">
                    <Label htmlFor="scenario" className="sr-only">
                      Scenario
                    </Label>
                    <Select value={selected} onValueChange={setSelected}>
                      <SelectTrigger id="scenario" className="shadow-none">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {scenarios.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const item = {
                        ...makeScenario(
                          n(s.portfolio),
                          n(s.contribution),
                          n(s.spending),
                        ),
                        name: `Scenario ${scenarios.length + 1}`,
                      };
                      setScenarios([...scenarios, item]);
                      setSelected(item.id);
                    }}
                  >
                    New
                  </Button>
                  <TooltipProvider>
                    <UiTooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label="Duplicate scenario"
                          onClick={() => {
                            const item = {
                              ...structuredClone(s),
                              id: newId(),
                              name: `${s.name} copy`,
                            };
                            setScenarios([...scenarios, item]);
                            setSelected(item.id);
                          }}
                        >
                          <Copy />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Duplicate scenario</TooltipContent>
                    </UiTooltip>
                    <UiTooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete scenario"
                            disabled={scenarios.length === 1}
                            onClick={() => {
                              const rest = scenarios.filter(
                                (item) => item.id !== s.id,
                              );
                              setScenarios(rest);
                              setSelected(rest[0]!.id);
                              setCompare(compare.filter((id) => id !== s.id));
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>Delete scenario</TooltipContent>
                    </UiTooltip>
                  </TooltipProvider>
                </div>
                <TabsList
                  aria-label="Simulator view"
                  className="mt-3 h-8 lg:hidden"
                >
                  <TabsTrigger value="projection" className="h-6 text-xs">
                    Projection
                  </TabsTrigger>
                  <TabsTrigger value="assumptions" className="h-6 text-xs">
                    Assumptions
                  </TabsTrigger>
                </TabsList>
              </section>
              <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(16rem,19rem)_minmax(0,1fr)]">
                <TabsContent
                  value="assumptions"
                  forceMount
                  className={cn(
                    "mt-0 min-w-0 lg:block",
                    mobileView !== "assumptions" && "hidden",
                  )}
                >
                  <ScenarioForm s={s} data={data} update={update} />
                </TabsContent>
                <TabsContent
                  value="projection"
                  forceMount
                  className={cn(
                    "mt-0 min-w-0 lg:block",
                    mobileView !== "projection" && "hidden",
                  )}
                >
                  <SimulationResults
                    s={s}
                    scenarios={scenarios}
                    compare={compare}
                    setCompare={setCompare}
                    update={update}
                  />
                </TabsContent>
              </div>
            </Tabs>
          )}
        </div>
      </div>
    </main>
  );
}
