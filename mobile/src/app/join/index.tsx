import { router } from "expo-router";
import { useState } from "react";
import { Button, Field, Muted, Screen, Title } from "@/components/ui";
import { isInviteCode } from "@/lib/pendingJoin";

/** Type the 8-character code a coach shared. */
export default function EnterCode() {
  const [code, setCode] = useState("");
  const clean = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return (
    <Screen>
      <Title>Join your team</Title>
      <Muted>Enter the 8-character code from your coach. It&apos;s on the team&apos;s invite link, or under the QR code.</Muted>
      <Field value={code} onChangeText={setCode} placeholder="K7QM4XPA" autoCapitalize="characters" autoCorrect={false} maxLength={12}
        style={{ fontSize: 24, letterSpacing: 4, textAlign: "center" }} onSubmitEditing={() => isInviteCode(clean) && router.push(`/join/${clean}`)} returnKeyType="go" />
      <Button title="Continue" disabled={!isInviteCode(clean)} onPress={() => router.push(`/join/${clean}`)} />
    </Screen>
  );
}
