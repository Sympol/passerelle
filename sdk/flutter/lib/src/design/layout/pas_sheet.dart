import 'package:flutter/widgets.dart';

import '../foundation/pas_theme.dart';
import '../tokens/pas_tokens.g.dart';

/// A bottom sheet surface: the grabber, then [child], scrolling when it does not fit.
/// The surface alone, so previews and screenshot tests can draw it; [showPasSheet] puts it in a window.
class PasSheet extends StatelessWidget {
  const PasSheet({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    final bottom = MediaQuery.paddingOf(context).bottom + MediaQuery.viewInsetsOf(context).bottom;
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(color: c.surface, borderRadius: PasShapes.sheet),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(PasSpace.s6, PasSpace.s5, PasSpace.s6, PasSpace.s6 + bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: PasSize.grabberWidth,
                height: PasSize.grabberHeight,
                decoration: BoxDecoration(color: c.lineStrong, borderRadius: PasShapes.badge),
              ),
            ),
            const SizedBox(height: PasSpace.s6),
            child,
          ],
        ),
      ),
    );
  }
}

/// Cross-fades between steps keyed by [stepKey]: in 377 ms, out 233 ms.
class PasStepSwitcher extends StatelessWidget {
  const PasStepSwitcher({super.key, required this.stepKey, required this.child});

  final Object stepKey;
  final Widget child;

  @override
  Widget build(BuildContext context) => AnimatedSwitcher(
    duration: PasDuration.stepIn,
    reverseDuration: PasDuration.stepOut,
    layoutBuilder: (current, previous) => Stack(alignment: Alignment.topCenter, children: [...previous, ?current]),
    child: KeyedSubtree(key: ValueKey(stepKey), child: child),
  );
}

/// Shows [builder]'s sheet over the app, sliding up on the scrim. Completes with the popped value.
Future<T?> showPasSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  required String barrierLabel,
  PasserelleColors? colors,
}) {
  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: true,
    barrierLabel: barrierLabel,
    barrierColor: (colors ?? PasserelleTheme.colorsOf(context)).scrim,
    transitionDuration: PasDuration.stepIn,
    pageBuilder: (context, _, _) => PasserelleTheme(
      colors: colors,
      child: Align(
        alignment: Alignment.bottomCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: PasSize.sheetMaxWidth),
          child: builder(context),
        ),
      ),
    ),
    transitionBuilder: (context, animation, _, child) => SlideTransition(
      position: Tween(
        begin: const Offset(0, 1),
        end: Offset.zero,
      ).animate(CurvedAnimation(parent: animation, curve: PasEasing.out)),
      child: child,
    ),
  );
}
