// Where field poses are measured from. The app, and WPILib up to 2026, use the blue corner with +X toward the red wall. WPILib 2027 moved the
// origin to the center of the field with +X toward the blue wall (Z up and counterclockwise-positive as before). Poses are converted only where
// they enter or leave the app.

export interface GroundPose { x: number; y: number; yaw: number }

/** The pose in the other convention: half a turn about the center of the field, so the same function goes both ways. */
export function swapOrigin<T extends GroundPose>(p: T, field: { length: number; width: number }): T {
  const yaw = p.yaw > 0 ? p.yaw - Math.PI : p.yaw + Math.PI
  return { ...p, x: field.length / 2 - p.x, y: field.width / 2 - p.y, yaw }
}

/** The same for a Pose3d as WPILib packs it: x, y, z, then the quaternion w, x, y, z. */
export function swapOrigin3d(p: ArrayLike<number>, field: { length: number; width: number }): number[] {
  return [field.length / 2 - p[0], field.width / 2 - p[1], p[2], -p[6], -p[5], p[4], p[3]]
}

/** Does the robot's Hello message say that its library works from the field's center (robot-lib/java-2027)? */
export function helloIsCentered(helloJson: string): boolean {
  try { return (JSON.parse(helloJson) as { fieldOrigin?: string }).fieldOrigin === 'center' } catch { return false }
}

/**
 * Do these NetworkTables topics or log entries come from WPILib 2027 robot code? WPILib publishes its match information in /DriverStation from 2027 on
 * (/FMSInfo before), and AdvantageKit logs the DriverStation's RobotMode (Autonomous and Test before).
 */
export function topicsAreCentered(names: readonly string[]): boolean {
  return names.some((n) => n.endsWith('/DriverStation/IsRedAlliance') || n.endsWith('/DriverStation/RobotMode'))
}
