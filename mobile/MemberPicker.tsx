import { useEffect, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import type { Member } from "../src/api";
import { AppSheet, EmptyState, Icon, LoadingRows } from "./Ui";
import { saveServerWithDeadline } from "./serverSave";

export function MemberPicker({ load, onSelect, onClose }: {
  load: () => Promise<Member[]>;
  onSelect: (member: Member) => void;
  onClose: () => void;
}) {
  const [members, setMembers] = useState<Member[]>([]),
    [query, setQuery] = useState(""), [loading, setLoading] = useState(true),
    [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    void saveServerWithDeadline(load).then(rows => { if (alive) setMembers(rows); })
      .catch(() => { if (alive) setError("Couldn’t load people. Try again."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [retry]);
  const rows = members.filter(m => m.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <AppSheet visible title="Mention someone" onClose={onClose} scroll={false}>
    <View style={{ margin: 16, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Icon name="search" size={20} color={colors.muted}/>
      <TextInput accessibilityLabel="Find a person" placeholder="Find a person" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCorrect={false} style={{ flex: 1, minHeight: 44, color: colors.foreground, fontSize: 16 }}/>
    </View>
    {loading ? <LoadingRows count={5}/> : error ? <EmptyState title={error} onRetry={() => setRetry(n => n + 1)}/> :
      <FlatList data={rows} keyExtractor={m => m.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }} ListEmptyComponent={<EmptyState title="No people found"/>} renderItem={({item}) =>
        <Pressable accessibilityRole="button" onPress={() => onSelect(item)} style={({pressed}) => ({minHeight: 52, paddingHorizontal: 12, borderRadius: 12, justifyContent: "center", backgroundColor: pressed ? colors.surface : "transparent"})}><Body>{item.name}</Body></Pressable>}/>
    }
  </AppSheet>;
}
