"use client";

import { useState } from "react";
import { FooterConfigForm } from "./FooterConfigForm";
import type { FooterConfigViewProps } from "./types";
import { useSyncedState } from "@/lib/hooks/use-synced-state";

export function FooterConfigView({ initialConfig }: FooterConfigViewProps) {
    const [config, setConfig] = useSyncedState(initialConfig);

    return (
        <div className="space-y-6">
            <FooterConfigForm initialConfig={config} />
        </div>
    );
}
