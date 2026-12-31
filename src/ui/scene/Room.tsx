import { ROOM } from '../../game/config'

export function Room() {
  const { halfWidth: w, height: h, back, front } = ROOM
  const depth = front - back
  const midZ = (front + back) / 2
  return (
    <>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0, midZ]}>
        <planeGeometry args={[w * 2, depth]} />
        <meshStandardMaterial color="#aaa398" roughness={0.9} />
      </mesh>
      {/* Half-metre floor lines help the player judge distance. */}
      <gridHelper args={[12, 24, '#918a7f', '#9c958a']} position={[0, 0.002, 0]} />
      <mesh position={[0, h / 2, back]}>
        <planeGeometry args={[w * 2, h]} />
        <meshStandardMaterial color="#d3cdc2" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * w, h / 2, midZ]} rotation-y={(-side * Math.PI) / 2}>
          <planeGeometry args={[depth, h]} />
          <meshStandardMaterial color="#c4bdb1" />
        </mesh>
      ))}
      <mesh rotation-x={Math.PI / 2} position={[0, h, midZ]}>
        <planeGeometry args={[w * 2, depth]} />
        <meshStandardMaterial color="#dcd7cd" />
      </mesh>
    </>
  )
}
