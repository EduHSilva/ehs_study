import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { Simulation, SimulationGenerateRequest } from './types'

export async function generateSimulation(request: SimulationGenerateRequest): Promise<Simulation> {
  return unwrap(await httpClient<DefaultResponse<Simulation>>('/study/simulations/generate', {
    method: 'POST',
    body: JSON.stringify(request)
  }))
}
