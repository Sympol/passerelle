import 'package:flutter/foundation.dart';

/// The type styles of the system.
enum PasTextStyle { caption, label, body, field, lead, leadStrong, title, button, mono, monoSmall }

/// What a text means, resolved to a colour by the theme.
enum PasTextTone { normal, muted, danger, pending }

enum PasTextAlign { start, center }

/// A line or paragraph of text.
sealed class TextUiModel {
  const TextUiModel();

  const factory TextUiModel.plain(
    String text, {
    PasTextStyle style,
    PasTextTone tone,
    PasTextAlign align,
    bool heading,
    bool announce,
    bool emphasis,
  }) = PlainTextUiModel;
}

@immutable
final class PlainTextUiModel extends TextUiModel {
  const PlainTextUiModel(
    this.text, {
    this.style = PasTextStyle.body,
    this.tone = PasTextTone.normal,
    this.align = PasTextAlign.start,
    this.heading = false,
    this.announce = false,
    this.emphasis = false,
  });

  final String text;
  final PasTextStyle style;
  final PasTextTone tone;
  final PasTextAlign align;

  /// Read as a heading by screen readers.
  final bool heading;

  /// Read aloud by screen readers when it changes.
  final bool announce;

  /// One step bolder than the style, e.g. an error under a field.
  final bool emphasis;

  @override
  bool operator ==(Object other) =>
      other is PlainTextUiModel &&
      other.text == text &&
      other.style == style &&
      other.tone == tone &&
      other.align == align &&
      other.heading == heading &&
      other.announce == announce &&
      other.emphasis == emphasis;

  @override
  int get hashCode => Object.hash(text, style, tone, align, heading, announce, emphasis);
}
