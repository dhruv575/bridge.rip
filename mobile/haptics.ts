import * as Haptics from "expo-haptics";
export const selectionFeedback = () => {
  void Haptics.selectionAsync().catch(() => {});
};
export const successFeedback = () => {
  void Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Success,
  ).catch(() => {});
};

export const reactionOpenFeedback = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
export const errorFeedback = () => {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
};
