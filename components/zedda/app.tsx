"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { defaultConfig } from "@/lib/defaults";
import type { AppConfig, Creator, ScreenResult } from "@/lib/types";
import { UNVERIFIED_LABEL } from "@/lib/types";
import { Notice } from "./bits";
import { downloadJson, getState, importFile, loadSample, runScreen, saveState } from "./client";
import { GuideView } from "./guide-view";
import { RulesView } from "./rules-view";
import { ScreenView } from "./screen-view";

export function ZeddaApp() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState("screen");
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [pool, setPool] = useState<Creator[]>([]);
  const [result, setResult] = useState<ScreenResult | null>(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getState()
      .then((state) => {
        if (cancelled) return;
        setConfig(state.config);
        setPool(state.pool);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "读不到本机数据");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function editConfig(next: AppConfig) {
    setConfig(next);
    setStale(true);
  }

  async function withBusy(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "处理失败");
    } finally {
      setBusy(false);
    }
  }

  if (!config) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-semibold">择达</h1>
        <p className="mt-3 text-sm text-muted-foreground">{error ?? "正在读取本机保存的条件和达人池…"}</p>
        {error ? (
          <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
            重试
          </Button>
        ) : null}
      </main>
    );
  }

  const current = config;

  return (
    <div className="min-h-full">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-md bg-primary text-lg font-semibold text-primary-foreground">择</div>
            <div>
              <p className="text-xs text-muted-foreground">达人条件筛选</p>
              <h1 className="text-2xl leading-none font-semibold">择达</h1>
            </div>
          </div>
          <p className="hidden max-w-sm text-right text-sm leading-6 text-muted-foreground sm:block">
            按可配置条件筛星图达人，控制大小号配比，导出可核对的推荐名单。
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-4">
        <Notice>
          正式筛选以你导入的巨量星图后台数据为准。公开渠道只作风格候选，每一行都会标注「{UNVERIFIED_LABEL}」，不能当作已确认的正式人选。本程序不登录、不抓取星图。
        </Notice>
        {error ? <div className="mt-3"><Notice tone="danger">{error}</Notice></div> : null}
        {notice ? <div className="mt-3"><Notice tone="ok">{notice}</Notice></div> : null}
      </div>
      <main className="mx-auto max-w-6xl px-4 pb-16">
        <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
          <TabsList className="h-10">
            <TabsTrigger value="screen" className="px-3">筛选</TabsTrigger>
            <TabsTrigger value="rules" className="px-3">规则表</TabsTrigger>
            <TabsTrigger value="guide" className="px-3">说明</TabsTrigger>
          </TabsList>
          <TabsContent value="screen" className="pt-4">
            <ScreenView
              config={current}
              pool={pool}
              result={result}
              stale={stale}
              busy={busy}
              onChange={editConfig}
              onScreen={() => {
                void withBusy(async () => {
                  const response = await runScreen(current, pool);
                  setConfig(response.config);
                  setResult(response.result);
                  setStale(false);
                  setNotice(response.result.mix.summary);
                });
              }}
              onImport={(file, mode) => {
                void withBusy(async () => {
                  const response = await importFile(file, mode);
                  if (response.pool) setPool(response.pool);
                  if (response.config) setConfig(response.config);
                  setResult(null);
                  setStale(false);
                  const warning = response.warnings?.length ? ` ${response.warnings.join(" ")}` : "";
                  setNotice(`${response.summary ?? "已导入。"}${warning}`);
                });
              }}
              onLoadSample={() => {
                void withBusy(async () => {
                  const response = await loadSample(false);
                  setPool(response.pool);
                  setConfig(response.config);
                  setResult(null);
                  setStale(false);
                  setNotice("已换上示例达人池。条件没动。");
                });
              }}
              onSave={() => {
                void withBusy(async () => {
                  const response = await saveState(current, pool);
                  setConfig(response.config);
                  setNotice("条件和达人池已写到本机 data/state.json。");
                });
              }}
              onExport={(format) => {
                if (!result) return;
                void withBusy(async () => {
                  await downloadJson("/api/export", { format, result }, format === "csv" ? "择达推荐名单.csv" : "择达推荐名单.xlsx");
                  setNotice(format === "csv" ? "已导出 CSV。" : "已导出 Excel。");
                });
              }}
              onDownloadSample={() => {
                void withBusy(async () => {
                  await downloadJson("/api/template", { kind: "pool" }, "择达示例达人池.xlsx");
                });
              }}
              onAddPublic={(creator) => {
                setPool((items) => [creator, ...items]);
                setStale(true);
                setNotice(`已加入「${creator.nickname}」。核验状态为「${UNVERIFIED_LABEL}」。记得保存或直接筛选。`);
              }}
              onRemove={(id) => {
                setPool((items) => items.filter((item) => item.id !== id));
                setStale(true);
              }}
              onClearPool={() => {
                if (!window.confirm("清空当前达人池？已保存的文件也会在下次保存时被覆盖。")) return;
                setPool([]);
                setResult(null);
                setStale(false);
                void withBusy(async () => {
                  await saveState(current, []);
                  setNotice("达人池已清空。");
                });
              }}
            />
          </TabsContent>
          <TabsContent value="rules" className="pt-4">
            <RulesView
              config={current}
              busy={busy}
              onChange={editConfig}
              onSave={() => {
                void withBusy(async () => {
                  const response = await saveState(current, pool);
                  setConfig(response.config);
                  setNotice("规则已保存。重新筛选后才会进名单。");
                });
              }}
              onReset={() => {
                editConfig(defaultConfig());
                setNotice("已恢复默认规则，尚未写入磁盘。点「保存规则」后才会记住。");
              }}
              onImport={(file) => {
                void withBusy(async () => {
                  const response = await importFile(file, "config");
                  if (response.config) setConfig(response.config);
                  setResult(null);
                  setStale(false);
                  setNotice(response.summary ?? "已导入规则表。");
                });
              }}
              onDownload={() => {
                void withBusy(async () => {
                  await downloadJson("/api/template", { kind: "config", config: current }, "择达规则表.xlsx");
                });
              }}
            />
          </TabsContent>
          <TabsContent value="guide" className="pt-4">
            <GuideView />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
