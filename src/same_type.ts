/**
 * Whether two types are the same, for the compiler: what keeps an Effect
 * schema saying exactly what a type declared beside it says, so that the
 * type keeps its comments and the schema reads it.
 */

/**
 * `true` when `A` and `B` are the same type, and `false` otherwise, so that
 *
 *   const SHAPE_IS_DECLARED: IsSameType<typeof Shape.Type, Declared> = true;
 *
 * compiles only while the two agree: a field left out of either, a field
 * that is optional in one and required in the other, and a field of another
 * type are each refused, where annotating the schema with the type
 * (`Schema.Codec<Declared>`) refuses only the last. It holds for a type
 * written out flat; an intersection of the same fields is not the same type
 * to it.
 */
export type IsSameType<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
