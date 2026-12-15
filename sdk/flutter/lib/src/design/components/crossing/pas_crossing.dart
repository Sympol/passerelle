import 'package:flutter/widgets.dart';

import 'models/crossing_ui_model.dart';
import 'variants/crossing_status.dart';

/// Les deux rives as a status, in the one 890 ms motion of the system.
class PasCrossing extends StatelessWidget {
  const PasCrossing(this.model, {super.key});

  final CrossingUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    StatusCrossingUiModel m => CrossingStatus(m),
  };
}
