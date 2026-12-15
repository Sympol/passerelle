import 'package:flutter/foundation.dart';

/// Where the crossing stands. Waiting: the minor bank breathes. Joined: green. Parted: red,
/// the banks apart. Faded: grey.
enum PasCrossingState { waiting, joined, parted, faded }

/// The Passerelle symbol as a status.
sealed class CrossingUiModel {
  const CrossingUiModel();

  const factory CrossingUiModel.status(PasCrossingState state, {required String accessibilityLabel}) =
      StatusCrossingUiModel;
}

@immutable
final class StatusCrossingUiModel extends CrossingUiModel {
  const StatusCrossingUiModel(this.state, {required this.accessibilityLabel});

  final PasCrossingState state;
  final String accessibilityLabel;
}
